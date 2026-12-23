/**
 * The chat box's store: chats in progress only; the leads mailbox stays the
 * system of record. A few Redis commands to Upstash's REST API by fetch, no
 * client library. Without its address (development, tests) they run against a
 * Map, which a deployment never uses: each instance would hold its own chats.
 */
export type Command = (string | number)[];
export type Redis = (commands: Command[]) => Promise<unknown[]>;

/** Five seconds by default: a store that answers in milliseconds, under a visitor waiting on a send. */
export function upstash(url: string, token: string, waitMs = 5_000): Redis {
  return async (commands) => {
    const response = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(commands),
      cache: "no-store",
      // An Upstash that hangs fails the call, rather than holding the chat's request open.
      signal: AbortSignal.timeout(waitMs),
    });
    if (!response.ok) throw new Error(`upstash answered ${response.status}`);
    const results = (await response.json()) as { result?: unknown; error?: string }[];
    return results.map(({ result, error }) => {
      if (error) throw new Error(`upstash: ${error}`);
      return result ?? null;
    });
  };
}

type Value = string | string[] | Map<string, string>;

/** The commands chat.ts sends, with Redis's answers, against a Map. */
export function memoryRedis(now: () => number = Date.now): Redis {
  const keys = new Map<string, { value: Value; until?: number }>();
  const live = (key: string) => {
    const entry = keys.get(key);
    if (entry?.until !== undefined && entry.until <= now()) keys.delete(key);
    return keys.get(key);
  };
  const list = (key: string) => (live(key)?.value as string[] | undefined) ?? [];
  const hash = (key: string) => {
    const value = live(key)?.value as Map<string, string> | undefined;
    if (value) return value;
    const fresh = new Map<string, string>();
    keys.set(key, { value: fresh });
    return fresh;
  };

  const run = ([name, key, ...args]: string[]): unknown => {
    switch (name) {
      case "GET":
        return (live(key!)?.value as string | undefined) ?? null;
      case "SET": {
        if (args.includes("NX") && live(key!)) return null;
        const ex = args.indexOf("EX");
        keys.set(key!, {
          value: args[0]!,
          ...(ex >= 0 ? { until: now() + Number(args[ex + 1]) * 1000 } : {}),
        });
        return "OK";
      }
      case "RPUSH": {
        const values = [...list(key!), ...args];
        keys.set(key!, { ...live(key!), value: values });
        return values.length;
      }
      case "LLEN":
        return list(key!).length;
      case "LRANGE":
        return list(key!);
      case "HSET": {
        const fields = hash(key!);
        let added = 0;
        for (let i = 0; i < args.length; i += 2) {
          if (!fields.has(args[i]!)) added++;
          fields.set(args[i]!, args[i + 1]!);
        }
        return added;
      }
      case "HSETNX": {
        const fields = hash(key!);
        if (fields.has(args[0]!)) return 0;
        fields.set(args[0]!, args[1]!);
        return 1;
      }
      case "HDEL": {
        const fields = hash(key!);
        return args.filter((field) => fields.delete(field)).length;
      }
      case "INCR": {
        const count = Number(live(key!)?.value ?? 0) + 1;
        keys.set(key!, { ...live(key!), value: String(count) });
        return count;
      }
      case "HGETALL":
        return [...((live(key!)?.value as Map<string, string> | undefined) ?? [])].flat();
      case "DEL":
        return live(key!) && keys.delete(key!) ? 1 : 0;
      case "EXPIRE": {
        const entry = live(key!);
        if (!entry || (args[1] === "NX" && entry.until !== undefined)) return 0;
        entry.until = now() + Number(args[0]) * 1000;
        return 1;
      }
      default:
        throw new Error(`memoryRedis does not know ${name}`);
    }
  };

  return async (commands) => commands.map((command) => run(command.map(String)));
}

/** HGETALL's flat [field, value, ...] as an object. */
export function fields(flat: unknown): Record<string, string> {
  const pairs = (flat as string[] | null) ?? [];
  const out: Record<string, string> = {};
  for (let i = 0; i < pairs.length; i += 2) out[pairs[i]!] = pairs[i + 1]!;
  return out;
}
