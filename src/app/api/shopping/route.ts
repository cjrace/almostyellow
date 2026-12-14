import { NextRequest } from "next/server";
import { z } from "zod";
import {
  addShoppingItems,
  checkApiKey,
  MAX_ITEMS_PER_REQUEST,
  MAX_TEXT_LENGTH,
  ShoppingApiError,
} from "@/services/shoppingapi";

// Adds items to the shopping list for outside services, with a key in the
// Authorization header. Add only, see src/services/shoppingapi.ts and
// docs/shoppingapi.md.

const MAX_BODY_BYTES = 8 * 1024;

const bodySchema = z
  .object({
    items: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(MAX_TEXT_LENGTH)
          // eslint-disable-next-line no-control-regex
          .refine((text) => !/[\u0000-\u001f\u007f]/.test(text)),
      )
      .min(1)
      .max(MAX_ITEMS_PER_REQUEST),
  })
  .strict();

const MESSAGES = {
  forbidden: "This endpoint is not for browsers.",
  too_large: "The request is too large.",
  unauthorised: "A valid key is needed.",
  invalid: `Send {"items": [...]} with 1 to ${String(MAX_ITEMS_PER_REQUEST)} items of up to ${String(MAX_TEXT_LENGTH)} characters.`,
  rate_limited: "Too many items have been added. Try again later.",
  unavailable: "The items could not be added. Try again.",
};

function reply(status: number, error: keyof typeof MESSAGES) {
  return Response.json(
    { error, message: MESSAGES[error] },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 401 && { "WWW-Authenticate": "Bearer" }),
      },
    },
  );
}

export async function POST(request: NextRequest) {
  // Outside services send no Origin, browsers always do. Turning browsers
  // away means a web page can never use the endpoint.
  if (request.headers.has("origin")) return reply(403, "forbidden");
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES)
    return reply(413, "too_large");

  // Only ever from the header: a key in a URL ends up in logs
  const label = checkApiKey(request.headers.get("authorization"));
  if (!label) return reply(401, "unauthorised");

  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) return reply(413, "too_large");
  let items: string[];
  try {
    items = bodySchema.parse(JSON.parse(body)).items;
  } catch {
    return reply(400, "invalid");
  }

  try {
    await addShoppingItems(label, items);
  } catch (error) {
    if (error instanceof ShoppingApiError) return reply(429, "rate_limited");
    console.error("Could not add shopping items", error);
    return reply(503, "unavailable");
  }
  // The number sent, not the number added, so the reply never shows what
  // was already on the list
  return Response.json(
    { ok: true, received: items.length },
    { headers: { "Cache-Control": "no-store" } },
  );
}
