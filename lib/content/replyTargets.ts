/**
 * Everything a reply can be attached to on the website's own pages, built from
 * the real content so the list can never drift out of date. The server
 * accepts a reply only for a key that exists here.
 */
import { openWhenLetters } from "./letters";
import { timeline } from "./timeline";
import { decemberChapter, decemberGoodbye } from "./december";

export type StaticKind = "letter" | "memory" | "story";

export interface ReplyTargetInfo {
  kind: StaticKind;
  key: string;
  title: string;
  /** Where to find the original on the site. */
  href: string;
}

function build(): Map<string, ReplyTargetInfo> {
  const map = new Map<string, ReplyTargetInfo>();
  const add = (t: ReplyTargetInfo) => map.set(`${t.kind}:${t.key}`, t);
  for (const l of openWhenLetters) add({ kind: "letter", key: l.id, title: l.title, href: "/#letters" });
  for (const m of timeline) add({ kind: "memory", key: m.id, title: m.title, href: "/#story" });
  add({ kind: "story", key: "december-chapter", title: decemberChapter.title, href: "/#long-distance" });
  add({ kind: "story", key: "december-goodbye", title: decemberGoodbye.title, href: "/#december" });
  return map;
}

const TARGETS = build();

export function getReplyTarget(kind: string, key: string): ReplyTargetInfo | null {
  return TARGETS.get(`${kind}:${key}`) ?? null;
}
