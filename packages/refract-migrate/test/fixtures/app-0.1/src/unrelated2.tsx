import React from "react";
import { cn } from "@/lib/cn";
import styles from "./card.module.css";
fetch("/api/theme.json");
export const el = <div className="my-colors-brand" style={{ color: "var(--my-colors-brand)" }} data-x={cn(styles, React)} />;
