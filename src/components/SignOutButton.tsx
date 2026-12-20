"use client";

import { IconLogout } from "@tabler/icons-react";
import { signOutAction } from "@/actions/signOutAction";
import Tile from "@/components/tile";
import tiles from "@/styles/tiles.module.css";

export function SignOutButton() {
  return (
    <form action={signOutAction} className={tiles.foot}>
      <Tile icon={<IconLogout />} title="Sign out" color="gray" size="wide" />
    </form>
  );
}
