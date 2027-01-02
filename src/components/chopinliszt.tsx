"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Accordion,
  Checkbox,
  Modal,
  Menu,
  Select,
  Button,
  Textarea,
  TextInput,
  Space,
  Group,
  ActionIcon,
  Text,
  Title,
  Divider,
  Alert,
  Kbd,
  VisuallyHidden,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowRight,
  IconArrowUp,
  IconDots,
  IconGripVertical,
  IconPencil,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
// Renamed so it does not hide the browser's own CSS.escape
import { CSS as DndCSS } from "@dnd-kit/utilities";
import { useDisclosure, useReducedMotion } from "@mantine/hooks";
import { signInWithCustomToken, signOut } from "firebase/auth";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { firestoreTokenAction } from "@/actions/firestoreTokenAction";
import { orderForMove, renumber } from "@/chopinliszt/order";
import {
  clientAuth,
  clientFirestore,
  type FirebaseClientConfig,
} from "@/firebase/client";

// Each item is its own Firestore document, read with a live listener so
// changes from the other person's device appear without a refresh. Changes
// show straight away and the Firestore SDK queues them while offline, sending
// them once the connection is back. The queue is only kept in memory, so
// changes not yet sent are lost if the page is closed.
//
// When two devices change the same item, the change that reaches Firestore
// last wins. A deleted item stays deleted: a change to it from a device that
// was offline is refused, because updateDoc only updates items that exist.
//
// Below the main list are extra lists, each a document in shoppingLists, shown
// collapsed. Their items carry the list's ID in listId; items without one are
// on the main list. Deleting a list deletes its items in the same batch, and
// the Security Rules refuse an item added to a list that no longer exists.
// Which extra lists are open is kept for the tab's session, as a phone often
// reloads a tab after switching apps.
//
// Items still to get can be reordered by dragging their handle, or with Move
// up and Move down in the menu that tapping the handle opens, which needs no
// dragging. A move only writes the moved item, with an order between its new
// neighbours, unless there is no room between them, when the list's items
// still to get are renumbered in one batch. The same menu moves the item to
// the bottom of another list.

export interface Item {
  id: string;
  text: string;
  checked: boolean;
  order: number;
  // The extra list it is on, or null for the main list
  listId: string | null;
  // Changed on this device but not yet saved to Firestore
  pending: boolean;
}

interface List {
  id: string;
  name: string;
  pending: boolean;
}

// A list an item can be moved to, with a null ID for the main list
interface Destination {
  id: string | null;
  name: string;
}

interface StoredItem {
  text: string;
  checked: boolean;
  order: number;
  listId?: string;
}

interface StoredList {
  name: string;
}

const COLLECTION = "shoppingItems";
const LISTS_COLLECTION = "shoppingLists";

// The Security Rules refuse anything longer
const MAX_TEXT_LENGTH = 255;
const MAX_LIST_NAME_LENGTH = 50;

// The main list's name, as its heading and in the add dialog's list picker
const MAIN_LIST_NAME = "Food shop";
// Mantine's Select needs a non-empty value for the main list
const MAIN_LIST_VALUE = "main";

const OPEN_LISTS_KEY = "chopinliszt-open-lists";

// The extra lists open earlier in this tab, or none. Storage can be blocked,
// and the page is first rendered on the server, where there is none.
function readOpenLists(): string[] {
  try {
    const stored = sessionStorage.getItem(OPEN_LISTS_KEY);
    const parsed: unknown = stored === null ? [] : JSON.parse(stored);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

// The browser's Firebase sign-in lasts as long as the page, so an open list
// checks this often that the session it came from is still valid
const SESSION_CHECK_MS = 5 * 60 * 1000;

const LOAD_FAILED = "Could not load the list. Try reloading the page.";

const LOAD_OFFLINE =
  "The list needs a connection to open. Reload the page once you have signal.";

const SAVE_FAILED =
  "A change could not be saved, so the list shows what was saved last. Someone may have deleted the item or its list on another device.";

// Online a change usually saves within a moment and a dropped connection often
// comes straight back, so only say so once it has lasted this long, rather
// than flashing a message every time
const SHOW_AFTER_MS = 1000;

// A request that never reached the server (fetch rejects with a TypeError) or
// Firebase's own network failure. The browser may not have noticed the signal
// go yet, or may think a weak one is fine, so navigator.onLine cannot be relied
// on to tell this from the server refusing.
function lostTheNetwork(failure: unknown) {
  return (
    !navigator.onLine ||
    failure instanceof TypeError ||
    (typeof failure === "object" &&
      failure !== null &&
      "code" in failure &&
      failure.code === "auth/network-request-failed")
  );
}

function subscribeToConnection(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

// Without a valid session the action sends the browser to the login page,
// and unmounting this list signs the browser out of Firebase
function checkSession() {
  // Offline the check cannot reach the server, so try again next time
  firestoreTokenAction().catch(() => undefined);
}

// Shows its children once they have been on the page for SHOW_AFTER_MS
function ShowAfterDelay({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setShow(true);
    }, SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return show ? children : null;
}

function ItemRow({
  item,
  onCheck,
  onDelete,
  handle,
}: {
  item: Item;
  onCheck: (checked: boolean) => void;
  onDelete: () => void;
  // The handle to move the item, shown on items that can be reordered
  handle?: ReactNode;
}) {
  return (
    <Group justify="space-between" wrap="nowrap" mb="sm">
      <Group gap={4} wrap="nowrap">
        {handle}
        <Checkbox
          id={item.id}
          checked={item.checked}
          onChange={(event) => {
            onCheck(event.currentTarget.checked);
          }}
          label={item.text}
          size="lg"
          // Keeps the box level with the handle and delete button when the
          // label wraps onto several lines
          styles={{ body: { alignItems: "center" } }}
          style={{ overflowWrap: "anywhere" }}
        />
        {item.pending && (
          <ShowAfterDelay>
            <Text size="xs" c="dimmed">
              Not synced yet
            </Text>
          </ShowAfterDelay>
        )}
      </Group>
      <ActionIcon
        aria-label={`Delete ${item.text}`}
        size="xl"
        variant="subtle"
        c="dimmed"
        onClick={onDelete}
      >
        <IconTrash />
      </ActionIcon>
    </Group>
  );
}

// Menu.Target gives the handle the menu's id, which is how focus finds it
// again after a move
function moveMenuId(item: Item) {
  return `move-${item.id}`;
}

// An item still to get, with a handle unless it is the only one and there is
// no other list to move it to. The row stays the same component either way, so
// an item added or ticked on the other device does not rebuild it and drop
// keyboard focus. Tapping or clicking the handle without moving it opens a menu
// to move it to another list, or to move it up or down for anyone who cannot
// drag (WCAG 2.5.7). A drag swallows the click it ends
// with, and picking the item up from the keyboard stops the click, so neither
// opens the menu.
function SortableItemRow({
  item,
  index,
  count,
  reducedMotion,
  destinations,
  onMove,
  onMoveToList,
  ...rowProps
}: {
  item: Item;
  index: number;
  count: number;
  reducedMotion: boolean;
  destinations: Destination[];
  onMove: (to: number) => void;
  onMoveToList: (to: Destination) => void;
  onCheck: (checked: boolean) => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    // Rows jump to their new places rather than slide
    ...(reducedMotion && { transition: null }),
  });
  const canReorder = count > 1;
  const canMove = canReorder || destinations.length > 0;
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: DndCSS.Translate.toString(transform),
        transition,
        position: "relative",
        // Lifted above the rows it passes, which would show through it
        ...(isDragging && {
          zIndex: 1,
          background: "var(--mantine-color-body)",
          boxShadow: "var(--mantine-shadow-md)",
          borderRadius: "var(--mantine-radius-md)",
        }),
      }}
    >
      <ItemRow
        item={item}
        {...rowProps}
        handle={
          canMove && (
            <Menu
              id={moveMenuId(item)}
              // Arrowing through many lists can scroll the handle off the screen,
              // which would otherwise hide the menu and drop focus
              hideDetached={false}
              position="bottom-start"
              withinPortal={false}
              withInitialFocusPlaceholder={false}
            >
              <Menu.Target>
                {/* touch-action: none lets a finger on the handle drag rather
                  than scroll the page */}
                <ActionIcon
                  ref={setActivatorNodeRef}
                  {...attributes}
                  {...listeners}
                  aria-label={`Move ${item.text}`}
                  size="xl"
                  variant="subtle"
                  color="gray"
                  // Keeps the full tap area but lines the grip up with the
                  // page's left edge
                  ml={-16}
                  style={{ touchAction: "none", cursor: "grab" }}
                >
                  <IconGripVertical />
                </ActionIcon>
              </Menu.Target>
              {/* Scrolls once there are many lists, as a menu that runs off
                the screen hides when the page scrolls to reach its end */}
              <Menu.Dropdown
                mah="min(20rem, 45dvh)"
                style={{ overflowY: "auto" }}
              >
                {canReorder && (
                  <>
                    <Menu.Item
                      leftSection={<IconArrowUp size={16} />}
                      disabled={index === 0}
                      onClick={() => {
                        onMove(index - 1);
                      }}
                    >
                      Move up
                    </Menu.Item>
                    <Menu.Item
                      leftSection={<IconArrowDown size={16} />}
                      disabled={index === count - 1}
                      onClick={() => {
                        onMove(index + 1);
                      }}
                    >
                      Move down
                    </Menu.Item>
                  </>
                )}
                {canReorder && destinations.length > 0 && <Menu.Divider />}
                {destinations.map((destination) => (
                  <Menu.Item
                    key={destination.id ?? ""}
                    leftSection={<IconArrowRight size={16} />}
                    maw="min(20rem, calc(100vw - 5rem))"
                    style={{ overflowWrap: "anywhere" }}
                    onClick={() => {
                      onMoveToList(destination);
                    }}
                  >
                    Move to {destination.name}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          )
        }
      />
    </div>
  );
}

// What screen readers hear while an item is dragged, by name and position
function dragAnnouncements(items: Item[]): Announcements {
  const name = (id: string | number) =>
    items.find((item) => item.id === id)?.text ?? "the item";
  const position = (id: string | number) =>
    `${String(items.findIndex((item) => item.id === id) + 1)} of ${String(items.length)}`;
  return {
    onDragStart: ({ active }) =>
      `Picked up ${name(active.id)}, at ${position(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${name(active.id)} is at ${position(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${name(active.id)} at ${position(over.id)}.`
        : `Dropped ${name(active.id)}.`,
    onDragCancel: ({ active }) =>
      `Cancelled. ${name(active.id)} is back at ${position(active.id)}.`,
  };
}

// What screen readers say about a handle, which depends on what it can do
function dragInstructions(canReorder: boolean, canChangeList: boolean) {
  if (!canReorder) {
    return "Tap, or press enter, to move the item to another list.";
  }
  const options = canChangeList
    ? "Move up, Move down and moving it to another list"
    : "Move up and Move down";
  return `Drag to move the item, or tap for ${options}. With a keyboard, press enter for the same options, or press space to pick it up, the up and down arrow keys to move it, then space to drop it, or escape to cancel.`;
}

// The items still to get, then the ticked ones under "Completed"
function ItemList({
  name,
  items,
  destinations,
  onCheck,
  onDelete,
  onMove,
  onMoveToList,
  onClearCompleted,
}: {
  name: string;
  items: Item[];
  destinations: Destination[];
  onCheck: (item: Item, checked: boolean) => void;
  onDelete: (item: Item, listItems: Item[]) => void;
  onMove: (item: Item, shown: Item[], to: number, fromMenu: boolean) => void;
  onMoveToList: (item: Item, listItems: Item[], to: Destination) => void;
  onClearCompleted: (checkedItems: Item[]) => void;
}) {
  const uncheckedItems = items.filter((item) => !item.checked);
  const checkedItems = items.filter((item) => item.checked);
  const reducedMotion = useReducedMotion();
  const sensors = useSensors(
    // A tap moves less than this, so it opens the handle's menu instead
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter is left to open the handle's menu
      keyboardCodes: {
        start: ["Space"],
        cancel: ["Escape"],
        end: ["Space", "Enter", "Tab"],
      },
      scrollBehavior: reducedMotion ? "auto" : "smooth",
    }),
  );
  const dropped = ({ active, over }: DragEndEvent) => {
    const item = uncheckedItems.find((other) => other.id === active.id);
    const to = uncheckedItems.findIndex((other) => other.id === over?.id);
    if (item && to !== -1) onMove(item, uncheckedItems, to, false);
  };
  return (
    <>
      {uncheckedItems.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={dropped}
          accessibility={{
            announcements: dragAnnouncements(uncheckedItems),
            screenReaderInstructions: {
              draggable: dragInstructions(
                uncheckedItems.length > 1,
                destinations.length > 0,
              ),
            },
          }}
        >
          <SortableContext
            items={uncheckedItems.map((item) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            {uncheckedItems.map((item, index) => (
              <SortableItemRow
                key={item.id}
                item={item}
                index={index}
                count={uncheckedItems.length}
                reducedMotion={reducedMotion}
                destinations={destinations}
                onMove={(to) => {
                  onMove(item, uncheckedItems, to, true);
                }}
                onMoveToList={(to) => {
                  onMoveToList(item, items, to);
                }}
                onCheck={(checked) => {
                  onCheck(item, checked);
                }}
                onDelete={() => {
                  onDelete(item, items);
                }}
              />
            ))}
          </SortableContext>
        </DndContext>
      )}

      {checkedItems.length > 0 && (
        <>
          <Space h="xl" />
          <Divider mb="sm" />
          <Group justify="space-between" mb="xs">
            <Text size="md">Completed</Text>
            <Button
              variant="subtle"
              c="dimmed"
              size="xs"
              aria-label={`Clear completed from ${name}`}
              onClick={() => {
                onClearCompleted(checkedItems);
              }}
            >
              Clear completed
            </Button>
          </Group>
          {checkedItems.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              onCheck={(checked) => {
                onCheck(item, checked);
              }}
              onDelete={() => {
                onDelete(item, items);
              }}
            />
          ))}
        </>
      )}
    </>
  );
}

// Where focus goes when nothing else in a list fits: the add button for the
// main list, or an extra list's heading
function listStart(listId: string | null) {
  return listId === null ? "#add-items" : `[data-list-heading="${listId}"]`;
}

function itemCheckbox(itemId: string) {
  return `#${CSS.escape(itemId)}`;
}

// Menu.Target sets the button's id itself, so the options button is found
// by a data attribute instead
function optionsButton(listId: string) {
  return `[data-list-options="${listId}"]`;
}

const ChopinLiszt = ({
  firebaseConfig,
}: {
  firebaseConfig: FirebaseClientConfig;
}) => {
  const [modalOpened, { open, close }] = useDisclosure(false);
  // The list the add dialog adds to, or null for the main list
  const [addToListId, setAddToListId] = useState<string | null>(null);
  const [nameModalOpened, nameModal] = useDisclosure(false);
  // The list being renamed, or null when creating one
  const [renaming, setRenaming] = useState<List | null>(null);
  const [listName, setListName] = useState("");
  const [listNameError, setListNameError] = useState<string | null>(null);
  const [deleteModalOpened, deleteModal] = useDisclosure(false);
  const [deleting, setDeleting] = useState<List | null>(null);
  // Extra lists start collapsed, apart from those open earlier in this tab
  const [openLists, setOpenLists] = useState<string[]>(readOpenLists);
  const [items, setItems] = useState<Item[] | null>(null);
  const [lists, setLists] = useState<List[] | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [newItemText, setNewItemText] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Said by screen readers after a tick, or a move from an item's menu
  const [moveStatus, setMoveStatus] = useState("");
  // The phone can report being online on a signal too weak to reach
  // Firestore, so also go by whether the list is showing saved data or only
  // what this page last saw
  const [connected, setConnected] = useState(true);
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_LISTS_KEY, JSON.stringify(openLists));
    } catch {
      // Without storage, lists start collapsed after a reload
    }
  }, [openLists]);

  // Ticking an item moves it between sections and deleting removes it, either
  // of which drops keyboard focus, so put it back once the list has updated.
  // Holds a selector, and keeps waiting until the element is there.
  const focusAfterUpdateRef = useRef<string | null>(null);
  // Set when that focus must not scroll the page
  const keepScrollRef = useRef(false);
  useEffect(() => {
    if (focusAfterUpdateRef.current === null) return;
    const target = document.querySelector<HTMLElement>(
      focusAfterUpdateRef.current,
    );
    if (!target) return;
    target.focus({ preventScroll: keepScrollRef.current });
    focusAfterUpdateRef.current = null;
    keepScrollRef.current = false;
  }, [items, lists]);

  // A selector for where focus goes once the list name or delete dialog has
  // closed. Those opened from a list's menu would otherwise send it back to a
  // menu item that has gone. Focus moved before the dialog's focus trap is
  // released would not stay, so wait for the closing animation and a frame.
  // The add dialog has its own, as it can open as the list name dialog closes.
  const focusAfterCloseRef = useRef<string | null>(null);
  const addFocusAfterCloseRef = useRef<string | null>(null);
  const focusAfterClose = (ref: { current: string | null }) => {
    const selector = ref.current;
    ref.current = null;
    if (selector === null) return;
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(selector)?.focus();
    });
  };

  // Signs the browser in to Firebase from the session, then listens to the
  // list until the page closes
  useEffect(() => {
    const auth = clientAuth(firebaseConfig);
    const db = clientFirestore(firebaseConfig);
    const closed = new AbortController();
    const isClosed = () => closed.signal.aborted;
    let stopListening: Unsubscribe | undefined;
    let stopListeningToLists: Unsubscribe | undefined;
    // A list opened again in the same tab is first shown from what this page
    // last saw, which should not count as losing the connection
    let synced = false;

    void (async () => {
      const token = await firestoreTokenAction();
      if (isClosed()) return;
      const { user } = await signInWithCustomToken(auth, token);
      if (isClosed()) return;
      setUid(user.uid);
      stopListening = onSnapshot(
        query(collection(db, COLLECTION), orderBy("order")),
        // Also called when a pending change is saved, to update its label
        { includeMetadataChanges: true },
        (snapshot) => {
          const { fromCache } = snapshot.metadata;
          if (!fromCache) synced = true;
          setConnected(!fromCache || !synced);
          setItems(
            snapshot.docs.map((item) => {
              const data = item.data() as StoredItem;
              return {
                id: item.id,
                text: data.text,
                checked: data.checked,
                order: data.order,
                listId: data.listId ?? null,
                pending: item.metadata.hasPendingWrites,
              };
            }),
          );
        },
        (listenError) => {
          console.error("Error listening to the list:", listenError);
          setError(LOAD_FAILED);
        },
      );
      stopListeningToLists = onSnapshot(
        query(collection(db, LISTS_COLLECTION), orderBy("order")),
        { includeMetadataChanges: true },
        (snapshot) => {
          setLists(
            snapshot.docs.map((list) => ({
              id: list.id,
              name: (list.data() as StoredList).name,
              pending: list.metadata.hasPendingWrites,
            })),
          );
        },
        (listenError) => {
          console.error("Error listening to the lists:", listenError);
          setError(LOAD_FAILED);
        },
      );
    })().catch((signInError: unknown) => {
      console.error("Error signing in to Firestore:", signInError);
      setError(lostTheNetwork(signInError) ? LOAD_OFFLINE : LOAD_FAILED);
    });

    return () => {
      closed.abort();
      stopListening?.();
      stopListeningToLists?.();
      void signOut(auth);
    };
  }, [firebaseConfig]);

  useEffect(() => {
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") checkSession();
    };
    const timer = setInterval(checkWhenVisible, SESSION_CHECK_MS);
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, []);

  // Changes not yet saved are lost if the page closes, so ask first. Phones
  // do not ask when the app is swiped away.
  const unsaved =
    (items?.some((item) => item.pending) ?? false) ||
    (lists?.some((list) => list.pending) ?? false);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved]);

  const saveFailed = (saveError: unknown) => {
    console.error("Error saving a change:", saveError);
    setError(SAVE_FAILED);
  };

  // The list the add dialog was adding to was deleted on another device
  const addToListGone =
    addToListId !== null &&
    lists !== null &&
    !lists.some((list) => list.id === addToListId);

  // Writes are not awaited: offline, they only settle once the change reaches
  // Firestore, but the list shows them straight away
  const addItems = () => {
    if (!uid || addToListGone) return;
    const texts = newItemText
      .split("\n")
      .map((text) => text.trim())
      .filter((text) => text !== "");
    if (texts.some((text) => text.length > MAX_TEXT_LENGTH)) {
      setInputError(
        `Each item must be ${String(MAX_TEXT_LENGTH)} characters or fewer.`,
      );
      return;
    }

    const db = clientFirestore(firebaseConfig);
    const now = Date.now();
    texts.forEach((text, index) => {
      setDoc(doc(collection(db, COLLECTION)), {
        text,
        checked: false,
        ...(addToListId === null ? {} : { listId: addToListId }),
        order: now + index,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      }).catch(saveFailed);
    });
    close();
    setNewItemText("");
    setInputError(null);
  };

  // Focus for when an item leaves its place: the next item down, or up at the
  // end
  const focusAfterLeaving = (item: Item, listItems: Item[]) => {
    const shown = [
      ...listItems.filter((other) => !other.checked),
      ...listItems.filter((other) => other.checked),
    ];
    const index = shown.findIndex((other) => other.id === item.id);
    const next = shown.filter((_, i) => i === index + 1 || i === index - 1);
    const nextItem = next.at(-1);
    focusAfterUpdateRef.current = nextItem
      ? itemCheckbox(nextItem.id)
      : listStart(item.listId);
  };

  // Saves the state the box was changed to, rather than flipping whatever is
  // stored, so a change that is sent twice cannot undo itself
  const setChecked = (item: Item, checked: boolean) => {
    if (!uid) return;
    // Focus moves on to the next item in the same section, not with this one,
    // so the screen stays put while ticking off items round the shop
    const section = (items ?? []).filter(
      (other) => other.listId === item.listId && other.checked === item.checked,
    );
    focusAfterLeaving(item, section);
    // Focusing would otherwise scroll anything in the lower half of the screen
    // up to the middle, as global.css gives it a large bottom scroll margin
    keepScrollRef.current = true;
    setMoveStatus(`${checked ? "Ticked" : "Unticked"} ${item.text}.`);
    const db = clientFirestore(firebaseConfig);
    updateDoc(doc(db, COLLECTION, item.id), {
      checked,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    }).catch(saveFailed);
  };

  const removeItem = (item: Item, listItems: Item[]) => {
    focusAfterLeaving(item, listItems);
    const db = clientFirestore(firebaseConfig);
    deleteDoc(doc(db, COLLECTION, item.id)).catch(saveFailed);
  };

  // Moves an item to the bottom of another list
  const moveToList = (item: Item, listItems: Item[], to: Destination) => {
    if (!uid) return;
    focusAfterLeaving(item, listItems);
    const orders = (items ?? [])
      .filter((other) => other.listId === to.id)
      .map((other) => other.order + 1);
    const db = clientFirestore(firebaseConfig);
    updateDoc(doc(db, COLLECTION, item.id), {
      listId: to.id ?? deleteField(),
      order: Math.max(Date.now(), ...orders),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    }).catch(saveFailed);
    setMoveStatus(`Moved ${item.text} to ${to.name}.`);
  };

  // Moves an item among the items still to get, as shown. A move from the
  // menu puts focus back on the item's handle, ready to move it again, and
  // says where it went. Dragging leaves focus on the handle, and dnd-kit says
  // where it went.
  const moveItem = (
    item: Item,
    shown: Item[],
    to: number,
    fromMenu: boolean,
  ) => {
    if (!uid) return;
    const from = shown.findIndex((other) => other.id === item.id);
    if (from === -1 || from === to || to < 0 || to >= shown.length) return;
    const db = clientFirestore(firebaseConfig);
    const order = orderForMove(
      shown.map((other) => other.order),
      from,
      to,
    );
    const newOrders = new Map<string, number>();
    if (order === null) {
      const moved = arrayMove(shown, from, to);
      const orders = renumber(moved.map((other) => other.order));
      moved.forEach((other, index) => newOrders.set(other.id, orders[index]));
    } else {
      newOrders.set(item.id, order);
    }
    // Firestore's listener only reports the move after dnd-kit has let go of
    // the rows, which would draw them in the old order and then slide them
    // into the new one. Reorder them now, in the same render as the drop, and
    // sort as the query does. A refused write is put right by the listener.
    setItems(
      (current) =>
        current
          ?.map((other) => ({
            ...other,
            order: newOrders.get(other.id) ?? other.order,
          }))
          .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1)) ?? null,
    );
    if (order === null) {
      const batch = writeBatch(db);
      for (const [id, newOrder] of newOrders) {
        batch.update(doc(db, COLLECTION, id), {
          order: newOrder,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      }
      batch.commit().catch(saveFailed);
    } else {
      updateDoc(doc(db, COLLECTION, item.id), {
        order,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      }).catch(saveFailed);
    }
    if (fromMenu) {
      focusAfterUpdateRef.current = `#${CSS.escape(moveMenuId(item))}`;
      setMoveStatus(
        `Moved ${item.text} to ${String(to + 1)} of ${String(shown.length)}.`,
      );
    }
  };

  // Deletes a list's ticked items together
  const clearCompleted = (checkedItems: Item[]) => {
    if (checkedItems.length === 0) return;
    focusAfterUpdateRef.current = listStart(checkedItems[0].listId);
    const db = clientFirestore(firebaseConfig);
    const batch = writeBatch(db);
    for (const item of checkedItems) {
      batch.delete(doc(db, COLLECTION, item.id));
    }
    batch.commit().catch(saveFailed);
  };

  // Focus goes back to the button that opened it, or for a list just created,
  // to the list's heading
  const openAddDialog = (listId: string | null, returnTo = "#add-items") => {
    setAddToListId(listId);
    addFocusAfterCloseRef.current = returnTo;
    open();
  };

  const openNameDialog = (list: List | null) => {
    setRenaming(list);
    focusAfterCloseRef.current = list ? optionsButton(list.id) : "#new-list";
    setListName(list?.name ?? "");
    setListNameError(null);
    nameModal.open();
  };

  // Creates a list, or renames the one being renamed
  const saveList = () => {
    if (!uid) return;
    const name = listName.trim();
    if (name === "") {
      setListNameError("Enter a name for the list.");
      return;
    }
    if (name.length > MAX_LIST_NAME_LENGTH) {
      setListNameError(
        `List names must be ${String(MAX_LIST_NAME_LENGTH)} characters or fewer.`,
      );
      return;
    }

    const db = clientFirestore(firebaseConfig);
    if (renaming) {
      updateDoc(doc(db, LISTS_COLLECTION, renaming.id), {
        name,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      }).catch(saveFailed);
    } else {
      // Open the new list, and the add dialog ready to fill it
      const ref = doc(collection(db, LISTS_COLLECTION));
      setDoc(ref, {
        name,
        order: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      }).catch(saveFailed);
      setOpenLists((current) => [...current, ref.id]);
      focusAfterCloseRef.current = null;
      nameModal.close();
      openAddDialog(ref.id, listStart(ref.id));
      return;
    }
    nameModal.close();
  };

  const confirmDeleteList = (list: List) => {
    setDeleting(list);
    focusAfterCloseRef.current = optionsButton(list.id);
    deleteModal.open();
  };

  // Deletes the list and its items together. A batch holds at most 500
  // changes, far more than a list needs.
  const deleteList = () => {
    if (!deleting) return;
    const db = clientFirestore(firebaseConfig);
    const batch = writeBatch(db);
    batch.delete(doc(db, LISTS_COLLECTION, deleting.id));
    for (const item of items ?? []) {
      if (item.listId === deleting.id) {
        batch.delete(doc(db, COLLECTION, item.id));
      }
    }
    batch.commit().catch(saveFailed);
    setOpenLists((current) => current.filter((id) => id !== deleting.id));
    focusAfterCloseRef.current = "#new-list";
    deleteModal.close();
  };

  const errorAlert =
    error === null ? null : (
      <Alert
        color="red"
        mb="md"
        withCloseButton
        closeButtonLabel="Dismiss"
        onClose={() => {
          setError(null);
        }}
      >
        {error}
      </Alert>
    );

  if (!items || !lists) {
    return errorAlert ?? <Text>Fetching list...</Text>;
  }

  // An item whose list has gone is not shown. The rules stop most, but one
  // added just as the list was deleted on another device can slip through.
  const itemsOn = (listId: string | null) =>
    items.filter((item) => item.listId === listId);
  const deletingItems = deleting ? itemsOn(deleting.id) : [];
  const deletingToGet = deletingItems.filter((item) => !item.checked).length;
  const deletingDone = deletingItems.length - deletingToGet;
  const plural = (count: number) => (count === 1 ? "item" : "items");
  const deletingParts = [
    ...(deletingToGet > 0
      ? [`${String(deletingToGet)} ${plural(deletingToGet)} still to get`]
      : []),
    ...(deletingDone > 0
      ? [`${String(deletingDone)} completed ${plural(deletingDone)}`]
      : []),
  ];

  const mainItems = itemsOn(null);
  const destinationsFrom = (listId: string | null): Destination[] =>
    [{ id: null, name: MAIN_LIST_NAME }, ...lists].filter(
      (list) => list.id !== listId,
    );

  return (
    <>
      <Modal
        opened={modalOpened}
        onClose={close}
        returnFocus={false}
        onExitTransitionEnd={() => {
          focusAfterClose(addFocusAfterCloseRef);
        }}
        closeButtonProps={{ "aria-label": "Close modal" }}
        title="Add new items"
      >
        <Select
          label="List"
          mb="md"
          allowDeselect={false}
          value={addToListId ?? MAIN_LIST_VALUE}
          onChange={(value) => {
            setAddToListId(
              value === null || value === MAIN_LIST_VALUE ? null : value,
            );
          }}
          // Shown while the dialog is open, so say so to screen readers
          errorProps={{ role: "alert" }}
          error={
            addToListGone
              ? "This list was deleted on another device. Choose another list."
              : null
          }
          data={[
            { value: MAIN_LIST_VALUE, label: MAIN_LIST_NAME },
            ...lists.map((list) => ({ value: list.id, label: list.name })),
            ...(addToListGone
              ? [{ value: addToListId, label: "Deleted list", disabled: true }]
              : []),
          ]}
        />
        <Textarea
          aria-label="New items, one per line"
          data-autofocus
          placeholder="Add new items, one per line..."
          description={
            <Text component="span" size="xs" visibleFrom="sm">
              Press <Kbd size="xs">Ctrl</Kbd> + <Kbd size="xs">Enter</Kbd> to
              add
            </Text>
          }
          aria-keyshortcuts="Control+Enter Meta+Enter"
          value={newItemText}
          onChange={(e) => {
            setNewItemText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              (e.ctrlKey || e.metaKey) &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              addItems();
            }
          }}
          error={inputError}
          autosize
          minRows={7}
        />
        <Button
          mt="md"
          onClick={addItems}
          aria-label="Add item(s) and close modal"
        >
          Add item(s)
        </Button>
      </Modal>

      <Modal
        opened={nameModalOpened}
        onClose={nameModal.close}
        returnFocus={false}
        onExitTransitionEnd={() => {
          focusAfterClose(focusAfterCloseRef);
        }}
        closeButtonProps={{ "aria-label": "Close list name dialog" }}
        title={renaming ? `Rename ${renaming.name}` : "New list"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveList();
          }}
        >
          <TextInput
            label="List name"
            data-autofocus
            maxLength={MAX_LIST_NAME_LENGTH}
            enterKeyHint="done"
            value={listName}
            onChange={(e) => {
              setListName(e.target.value);
            }}
            error={listNameError}
          />
          <Button type="submit" mt="md">
            {renaming ? "Save name" : "Create list"}
          </Button>
        </form>
      </Modal>

      <Modal
        opened={deleteModalOpened}
        onClose={deleteModal.close}
        returnFocus={false}
        onExitTransitionEnd={() => {
          focusAfterClose(focusAfterCloseRef);
        }}
        closeButtonProps={{ "aria-label": "Close deletion confirmation" }}
        title={`Delete ${deleting?.name ?? "list"}?`}
      >
        <Text>
          {deletingParts.length === 0
            ? "This deletes the list."
            : `This deletes the list, along with ${deletingParts.join(" and ")}.`}{" "}
          It cannot be undone.
        </Text>
        <Group mt="md">
          <Button variant="default" onClick={deleteModal.close}>
            Cancel
          </Button>
          <Button color="red" onClick={deleteList}>
            Delete list
          </Button>
        </Group>
      </Modal>

      {errorAlert}
      <VisuallyHidden role="status">{moveStatus}</VisuallyHidden>
      {(!online || !connected) && (
        <ShowAfterDelay>
          <Alert mb="md">
            You&apos;re offline. Changes will sync when you reconnect, as long
            as this page stays open.
          </Alert>
        </ShowAfterDelay>
      )}

      <Title order={2} size="h3" mb="md">
        {MAIN_LIST_NAME}
      </Title>
      <Button
        id="add-items"
        onClick={() => {
          openAddDialog(null);
        }}
        data-pending={unsaved || undefined}
      >
        Add new item(s)
      </Button>
      <Space h="xl" />

      <ItemList
        name={MAIN_LIST_NAME}
        items={mainItems}
        destinations={destinationsFrom(null)}
        onCheck={setChecked}
        onDelete={removeItem}
        onClearCompleted={clearCompleted}
        onMove={moveItem}
        onMoveToList={moveToList}
      />

      <Divider my="xl" />
      <Group justify="space-between" mb="md">
        <Title order={2} size="h3">
          Other lists
        </Title>
        <Button
          id="new-list"
          variant="subtle"
          // The same orange as the site's links, which is also darker in the
          // light scheme so it keeps its contrast
          c="var(--mantine-color-anchor)"
          // Mantine's orange hover fill leaves this text below 4.5:1
          style={{ "--button-hover": "var(--mantine-color-default-hover)" }}
          leftSection={<IconPlus size={18} />}
          onClick={() => {
            openNameDialog(null);
          }}
        >
          New list
        </Button>
      </Group>

      {lists.length > 0 && (
        // Mantine only notices reduced motion after the first render, and in
        // its default mode that remounts a new list's panel, losing the focus
        // just given to its add button. Hiding with display: none keeps the
        // same elements either way.
        <Accordion
          keepMountedMode="display-none"
          multiple
          order={3}
          variant="separated"
          value={openLists}
          onChange={setOpenLists}
        >
          {lists.map((list) => {
            const listItems = itemsOn(list.id);
            const toGet = listItems.filter((item) => !item.checked).length;
            return (
              <Accordion.Item key={list.id} value={list.id}>
                <Group wrap="nowrap" gap="xs" pr="sm">
                  <Accordion.Control
                    flex={1}
                    miw={0}
                    data-list-heading={list.id}
                  >
                    <Group gap="xs" align="baseline">
                      <Text fw={500} style={{ overflowWrap: "anywhere" }}>
                        {list.name}
                      </Text>
                      <Text size="sm" c="dimmed">
                        {toGet > 0
                          ? `${String(toGet)} to get`
                          : listItems.length > 0
                            ? "All done"
                            : "Empty"}
                      </Text>
                      {list.pending && (
                        <ShowAfterDelay>
                          <Text size="xs" c="dimmed">
                            Not synced yet
                          </Text>
                        </ShowAfterDelay>
                      )}
                    </Group>
                  </Accordion.Control>
                  {/* Kept inside the page's landmarks, with focus on the first
                      item rather than an unnamed placeholder, which axe flags */}
                  <Menu
                    position="bottom-end"
                    withinPortal={false}
                    withInitialFocusPlaceholder={false}
                  >
                    <Menu.Target>
                      <ActionIcon
                        data-list-options={list.id}
                        aria-label={`Options for ${list.name}`}
                        size="xl"
                        variant="subtle"
                        c="dimmed"
                      >
                        <IconDots />
                      </ActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item
                        leftSection={<IconPencil size={16} />}
                        onClick={() => {
                          openNameDialog(list);
                        }}
                      >
                        Rename
                      </Menu.Item>
                      {/* A divider rather than red text, which fails contrast
                          when focused, keeps Delete apart from Rename */}
                      <Menu.Divider />
                      <Menu.Item
                        leftSection={<IconTrash size={16} />}
                        onClick={() => {
                          confirmDeleteList(list);
                        }}
                      >
                        Delete
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                </Group>
                <Accordion.Panel>
                  {listItems.length === 0 && (
                    <Text c="dimmed">Nothing on this list yet.</Text>
                  )}
                  <ItemList
                    name={list.name}
                    items={listItems}
                    destinations={destinationsFrom(list.id)}
                    onCheck={setChecked}
                    onDelete={removeItem}
                    onMove={moveItem}
                    onMoveToList={moveToList}
                    onClearCompleted={clearCompleted}
                  />
                </Accordion.Panel>
              </Accordion.Item>
            );
          })}
        </Accordion>
      )}
    </>
  );
};

export default ChopinLiszt;
