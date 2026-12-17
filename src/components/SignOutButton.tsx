"use client";

import { Button, Group } from "@mantine/core";
import { IconLogout } from "@tabler/icons-react";
import { signOutAction } from "@/actions/signOutAction";
import header from "@/styles/header.module.css";

export function SignOutButton() {
  return (
    <Group justify="center">
      <form action={signOutAction}>
        <Button
          type="submit"
          variant="default"
          radius="xl"
          leftSection={<IconLogout size={18} />}
          className={header.control}
        >
          Sign out
        </Button>
      </form>
    </Group>
  );
}
