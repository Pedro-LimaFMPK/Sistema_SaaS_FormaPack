import { test } from "vitest";
import { deepStrictEqual, strictEqual } from "node:assert";
import { parseStorageRef } from "./uploads";

test("extrai bucket e caminho de URL assinada expirada", () => {
  deepStrictEqual(parseStorageRef("https://x.supabase.co/storage/v1/object/sign/request-files/engineering/a/b%20c.jpg?token=abc"),
    { bucket: "request-files", path: "engineering/a/b c.jpg" });
});
test("resolve caminho relativo com bucket", () => {
  deepStrictEqual(parseStorageRef("plantas-tecnicas/f/x.png"), { bucket: "plantas-tecnicas", path: "f/x.png" });
});
test("recusa blob:", () => {
  strictEqual(parseStorageRef("blob:http://localhost/123"), null);
});
