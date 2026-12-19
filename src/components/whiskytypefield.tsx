import { Box, Select } from "@mantine/core";
import type { ComponentProps } from "react";
import { WhiskyTypeGuide } from "@/components/whiskytypeguide";
import {
  describeWhiskyType,
  whiskyTypeLabels,
} from "@/whiskyjournal/whiskytypes";

// The forms' whisky type dropdown, with the chosen type's definition under it
// and the full guide to compare them
export function WhiskyTypeField(props: ComponentProps<typeof Select<string>>) {
  return (
    <Box mb="lg">
      <Select
        mb="xs"
        label="Whisky type"
        placeholder="Select whisky type"
        data={whiskyTypeLabels}
        description={describeWhiskyType(props.value ?? null)}
        inputWrapperOrder={["label", "input", "description", "error"]}
        withAsterisk
        {...props}
      />
      <WhiskyTypeGuide title="View all whisky type definitions" />
    </Box>
  );
}
