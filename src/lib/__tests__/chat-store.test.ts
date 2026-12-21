/**
 * @jest-environment node
 */
import { fields, memoryRedis, upstash } from "../chat-store";

describe("upstash", () => {
  let fetchSpy: jest.SpyInstance;

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const answer = (body: unknown, status = 200) => {
    fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue(Response.json(body, { status }));
  };

  it("sends every command in one pipeline call, with the token, never cached", async () => {
    answer([{ result: "OK" }, { result: 3 }]);
    const redis = upstash("https://kv.example.upstash.io", "kv-token");
    await redis([
      ["SET", "a", "1", "EX", 60],
      ["RPUSH", "b", "x"],
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://kv.example.upstash.io/pipeline");
    expect(init).toMatchObject({
      method: "POST",
      headers: { authorization: "Bearer kv-token" },
      cache: "no-store",
    });
    expect(JSON.parse(init.body)).toEqual([
      ["SET", "a", "1", "EX", 60],
      ["RPUSH", "b", "x"],
    ]);
  });

  it("answers each command in order, with null for a missing key", async () => {
    answer([{ result: "1" }, { result: null }, {}]);
    const redis = upstash("https://kv.example", "t");
    expect(
      await redis([
        ["GET", "a"],
        ["GET", "b"],
        ["GET", "c"],
      ]),
    ).toEqual(["1", null, null]);
  });

  it("throws with the status when Upstash refuses the call", async () => {
    answer({ error: "Unauthorized" }, 401);
    await expect(upstash("https://kv.example", "wrong")([["GET", "a"]])).rejects.toThrow(
      "upstash answered 401",
    );
  });

  it("throws Redis's own error when one command in the pipeline fails", async () => {
    answer([{ result: "OK" }, { error: "WRONGTYPE Operation against a key" }]);
    const redis = upstash("https://kv.example", "t");
    await expect(
      redis([
        ["SET", "a", "1"],
        ["RPUSH", "a", "x"],
      ]),
    ).rejects.toThrow("upstash: WRONGTYPE Operation against a key");
  });

  it("waits five seconds for Upstash by default, or the wait it is given", async () => {
    const timeout = jest.spyOn(AbortSignal, "timeout");
    answer([{ result: "OK" }]);
    await upstash("https://kv.example", "t")([["GET", "a"]]);
    answer([{ result: "OK" }]);
    await upstash("https://kv.example", "t", 250)([["GET", "a"]]);
    expect(timeout.mock.calls).toEqual([[5_000], [250]]);
    expect(fetchSpy.mock.calls.at(-1)![1].signal === timeout.mock.results.at(-1)!.value).toBe(true);
    timeout.mockRestore();
  });

  it("fails the call when Upstash does not answer in time", async () => {
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) =>
            init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason)),
          ),
      );
    await expect(upstash("https://kv.example", "t", 20)([["GET", "a"]])).rejects.toMatchObject({
      name: "TimeoutError",
    });
  });

  it("never puts the token in the error", async () => {
    answer({}, 500);
    await expect(upstash("https://kv.example", "kv-secret")([["GET", "a"]])).rejects.not.toThrow(
      /kv-secret/,
    );
  });
});

describe("memoryRedis", () => {
  let t: number;
  let r: ReturnType<typeof memoryRedis>;
  const redis = () => memoryRedis(() => t);
  const one = async (r: ReturnType<typeof memoryRedis>, ...command: (string | number)[]) =>
    (await r([command]))[0];

  beforeEach(() => {
    t = 1_000_000;
    r = redis();
  });

  describe("GET and SET", () => {
    it("answers null for a key never set", async () => {
      expect(await one(redis(), "GET", "nothing")).toBeNull();
    });

    it("keeps a value and answers OK", async () => {
      expect(await one(r, "SET", "k", "v")).toBe("OK");
      expect(await one(r, "GET", "k")).toBe("v");
    });

    it("overwrites a value", async () => {
      await r([
        ["SET", "k", "old"],
        ["SET", "k", "new"],
      ]);
      expect(await one(r, "GET", "k")).toBe("new");
    });

    it("forgets a value once its EX seconds have passed, and not a moment before", async () => {
      await one(r, "SET", "k", "v", "EX", 10);
      t += 9_999;
      expect(await one(r, "GET", "k")).toBe("v");
      t += 1;
      expect(await one(r, "GET", "k")).toBeNull();
    });

    it("drops the old expiry when a key is set again without EX, as Redis does", async () => {
      await one(r, "SET", "k", "v", "EX", 10);
      await one(r, "SET", "k", "w");
      t += 60_000;
      expect(await one(r, "GET", "k")).toBe("w");
    });

    it("with NX, sets a key that is absent", async () => {
      expect(await one(r, "SET", "k", "v", "NX")).toBe("OK");
      expect(await one(r, "GET", "k")).toBe("v");
    });

    it("with NX, answers null and leaves a key that is present", async () => {
      await one(r, "SET", "k", "first");
      expect(await one(r, "SET", "k", "second", "NX", "EX", 10)).toBeNull();
      expect(await one(r, "GET", "k")).toBe("first");
    });

    it("with NX, sets a key whose earlier value has expired", async () => {
      await one(r, "SET", "k", "old", "EX", 1);
      t += 1_000;
      expect(await one(r, "SET", "k", "new", "NX")).toBe("OK");
      expect(await one(r, "GET", "k")).toBe("new");
    });

    it("stores numbers as strings, as Redis answers them", async () => {
      await one(r, "SET", "k", 42);
      expect(await one(r, "GET", "k")).toBe("42");
    });
  });

  describe("RPUSH and LRANGE", () => {
    it("answers an empty list for a key never pushed to", async () => {
      expect(await one(redis(), "LRANGE", "list", 0, -1)).toEqual([]);
    });

    it("appends in order and answers the new length", async () => {
      expect(await one(r, "RPUSH", "list", "a")).toBe(1);
      expect(await one(r, "RPUSH", "list", "b", "c")).toBe(3);
      expect(await one(r, "LRANGE", "list", 0, -1)).toEqual(["a", "b", "c"]);
    });

    it("keeps the list's expiry across a push, as Redis does", async () => {
      await one(r, "RPUSH", "list", "a");
      await one(r, "EXPIRE", "list", 10);
      t += 5_000;
      await one(r, "RPUSH", "list", "b");
      expect(await one(r, "LRANGE", "list", 0, -1)).toEqual(["a", "b"]);
      t += 5_000;
      expect(await one(r, "LRANGE", "list", 0, -1)).toEqual([]);
    });

    it("starts a fresh list once the old one has expired", async () => {
      await one(r, "RPUSH", "list", "old");
      await one(r, "EXPIRE", "list", 1);
      t += 1_000;
      expect(await one(r, "RPUSH", "list", "new")).toBe(1);
      t += 60_000;
      expect(await one(r, "LRANGE", "list", 0, -1)).toEqual(["new"]);
    });
  });

  describe("HSET, HSETNX and HGETALL", () => {
    it("answers an empty list for a hash never set", async () => {
      expect(await one(redis(), "HGETALL", "h")).toEqual([]);
    });

    it("sets several fields at once and answers how many it added", async () => {
      expect(await one(r, "HSET", "h", "page", "/pricing", "locale", "en")).toBe(2);
      expect(await one(r, "HGETALL", "h")).toEqual(["page", "/pricing", "locale", "en"]);
    });

    it("updates a field and keeps the others", async () => {
      await one(r, "HSET", "h", "a", "1", "b", "2");
      await one(r, "HSET", "h", "a", "3");
      expect(fields(await one(r, "HGETALL", "h"))).toEqual({ a: "3", b: "2" });
    });

    it("counts only the fields it added, as Redis does: 0 for an update", async () => {
      await one(r, "HSET", "h", "a", "1");
      expect(await one(r, "HSET", "h", "a", "2")).toBe(0);
      expect(await one(r, "HSET", "h", "a", "3", "b", "1")).toBe(1);
    });

    it("with HSETNX, sets an absent field and answers 1", async () => {
      expect(await one(r, "HSETNX", "h", "phone", "971501234567")).toBe(1);
      expect(fields(await one(r, "HGETALL", "h"))).toEqual({ phone: "971501234567" });
    });

    it("with HSETNX, answers 0 and leaves a field that is present", async () => {
      await one(r, "HSET", "h", "phone", "first");
      expect(await one(r, "HSETNX", "h", "phone", "second")).toBe(0);
      expect(fields(await one(r, "HGETALL", "h"))).toEqual({ phone: "first" });
    });

    it("forgets every field once the hash expires, and starts it fresh on the next HSET", async () => {
      await one(r, "HSET", "h", "old", "1");
      await one(r, "EXPIRE", "h", 1);
      t += 1_000;
      expect(await one(r, "HGETALL", "h")).toEqual([]);
      await one(r, "HSET", "h", "new", "2");
      expect(fields(await one(r, "HGETALL", "h"))).toEqual({ new: "2" });
    });
  });

  describe("DEL", () => {
    it("answers 1 and forgets a key that exists", async () => {
      await one(r, "SET", "k", "v", "NX", "EX", 60);
      expect(await one(r, "DEL", "k")).toBe(1);
      expect(await one(r, "SET", "k", "again", "NX", "EX", 60)).toBe("OK");
    });

    it("answers 0 for a key that does not exist, or has expired", async () => {
      expect(await one(r, "DEL", "ghost")).toBe(0);
      await one(r, "SET", "k", "v", "EX", 1);
      t += 1_000;
      expect(await one(r, "DEL", "k")).toBe(0);
    });
  });

  describe("EXPIRE", () => {
    it("answers 0 for a key that does not exist, and creates nothing", async () => {
      expect(await one(r, "EXPIRE", "ghost", 10)).toBe(0);
      expect(await one(r, "GET", "ghost")).toBeNull();
    });

    it("answers 1 and forgets the key after that many seconds", async () => {
      await one(r, "SET", "k", "v");
      expect(await one(r, "EXPIRE", "k", 2)).toBe(1);
      t += 1_999;
      expect(await one(r, "GET", "k")).toBe("v");
      t += 1;
      expect(await one(r, "GET", "k")).toBeNull();
    });

    it("pushes an expiry further out when renewed", async () => {
      await one(r, "SET", "k", "v", "EX", 2);
      t += 1_500;
      await one(r, "EXPIRE", "k", 2);
      t += 1_500;
      expect(await one(r, "GET", "k")).toBe("v");
    });
  });

  describe("INCR, LLEN and HDEL, for the limits and the hand-off", () => {
    it("counts up from nothing, keeping any expiry the key has", async () => {
      expect(await one(r, "INCR", "n")).toBe(1);
      await one(r, "EXPIRE", "n", 10);
      expect(await one(r, "INCR", "n")).toBe(2);
      t += 10_000;
      expect(await one(r, "GET", "n")).toBeNull();
      expect(await one(r, "INCR", "n")).toBe(1);
    });

    it("sets an expiry with NX only where the key has none, as Redis does", async () => {
      await one(r, "INCR", "n");
      expect(await one(r, "EXPIRE", "n", 10, "NX")).toBe(1);
      expect(await one(r, "EXPIRE", "n", 99, "NX")).toBe(0);
      t += 10_000;
      expect(await one(r, "GET", "n")).toBeNull();
    });

    it("answers a list's length, and 0 for a missing one", async () => {
      await one(r, "RPUSH", "list", "a", "b");
      expect(await one(r, "LLEN", "list")).toBe(2);
      expect(await one(r, "LLEN", "nothing")).toBe(0);
    });

    it("deletes a hash's fields, answering how many there were", async () => {
      await one(r, "HSET", "h", "a", "1", "b", "2");
      expect(await one(r, "HDEL", "h", "a", "missing")).toBe(1);
      expect(await one(r, "HGETALL", "h")).toEqual(["b", "2"]);
    });
  });

  it("answers a pipeline in the order it was sent", async () => {
    expect(
      await r([
        ["SET", "k", "v"],
        ["RPUSH", "list", "a"],
        ["GET", "k"],
        ["HSET", "h", "f", "1"],
      ]),
    ).toEqual(["OK", 1, "v", 1]);
  });

  it("refuses a command it does not know, rather than pretending it ran", async () => {
    await expect(redis()([["FLUSHALL"]])).rejects.toThrow("memoryRedis does not know FLUSHALL");
  });

  it("keeps time by the real clock when none is given", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(5_000);
    try {
      const r = memoryRedis();
      await one(r, "SET", "k", "v", "EX", 1);
      now.mockReturnValue(5_999);
      expect(await one(r, "GET", "k")).toBe("v");
      now.mockReturnValue(6_000);
      expect(await one(r, "GET", "k")).toBeNull();
    } finally {
      now.mockRestore();
    }
  });
});

describe("fields", () => {
  it("turns HGETALL's flat list into an object", () => {
    expect(fields(["page", "/pricing", "locale", "ar"])).toEqual({
      page: "/pricing",
      locale: "ar",
    });
  });

  it("answers an empty object for an empty hash", () => {
    expect(fields([])).toEqual({});
  });

  it("answers an empty object for a missing hash", () => {
    expect(fields(null)).toEqual({});
  });
});
