"use client";

import { t, type Key } from "@/i18n";
import type { Paragraph } from "@/lib/types";

const KIND: Record<Paragraph["kind"], Key> = { heading: "kind_heading", text: "kind_text", list_item: "kind_list_item", equation: "kind_equation", figure: "kind_figure" };
export const kindLabel = (kind: Paragraph["kind"]) => t(KIND[kind]);
