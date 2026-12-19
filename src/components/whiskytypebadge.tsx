import { Badge, Popover, Text, Title, useMatches } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { PiGrains } from "react-icons/pi";
import { describeWhiskyType } from "@/whiskyjournal/whiskytypes";
import classes from "@/styles/whiskytypebadge.module.css";

// A whisky's type, which explains itself when tapped or clicked
export function WhiskyTypeBadge({ type }: { type: string }) {
  const description = describeWhiskyType(type);
  // On a phone, fill the screen less a margin each side, so it sits centred
  // wherever the badge is
  const width = useMatches<number | string>({
    base: "calc(100% - 2rem)",
    sm: 280,
  });

  // Nothing to explain, so show the stored value as it is
  if (!description) {
    return (
      <Badge variant="default" size="lg" leftSection={<PiGrains />}>
        {type}
      </Badge>
    );
  }

  return (
    // Focus moves into the popover, so screen readers read it and Escape closes
    // it, then goes back to the badge
    <Popover
      width={width}
      shadow="md"
      withArrow
      trapFocus
      returnFocus
      middlewares={{ flip: true, shift: { padding: 16 } }}
    >
      <Popover.Target>
        <Badge
          component="button"
          type="button"
          variant="default"
          size="lg"
          className={classes.badge}
          leftSection={<PiGrains />}
          rightSection={<IconInfoCircle size="1rem" aria-hidden />}
          aria-label={`${type}, whisky type definition`}
        >
          {type}
        </Badge>
      </Popover.Target>
      <Popover.Dropdown>
        <Title order={3} size="h5" mb={4}>
          {type}
        </Title>
        <Text size="sm">{description}</Text>
      </Popover.Dropdown>
    </Popover>
  );
}
