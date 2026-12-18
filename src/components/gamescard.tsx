"use client";

import Link from "next/link";
import NextImage from "next/image";
import { Anchor, Card, Text, Image, Group, Box, Badge } from "@mantine/core";
import { IconArrowUpRight } from "@tabler/icons-react";
import styles from "@/styles/cards.module.css";

interface GamesCardProps {
  imagePath: string;
  title: string;
  description: string;
  link: string;
  experimental?: boolean;
}

// The whole card is the link: the title's link is stretched over it
export default function GamesCard({
  imagePath,
  title,
  description,
  link,
  experimental,
}: GamesCardProps) {
  return (
    <Card
      component="article"
      shadow="xs"
      p="sm"
      h="100%"
      className={styles.card}
    >
      <Group wrap="nowrap" gap="sm" miw={0} className={styles.body}>
        <Image
          component={NextImage}
          width={40}
          height={40}
          sizes="(min-width: 62em) 112px, 40px"
          aria-hidden
          alt=""
          src={imagePath}
          fit="contain"
          className={styles.image}
        />
        <Box miw={0} flex={1} pr="lg" className={styles.text}>
          <Group gap="xs" className={styles.heading}>
            <Text component="h2" size="md" fw={500} className={styles.title}>
              <Anchor
                component={Link}
                href={link}
                c="inherit"
                underline="never"
                className={styles.link}
              >
                {title}
              </Anchor>
            </Text>
            {experimental && (
              <Badge variant="default" size="sm">
                Experimental
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed" className={styles.description}>
            {description}
          </Text>
        </Box>
      </Group>
      <IconArrowUpRight className={styles.arrow} aria-hidden />
    </Card>
  );
}
