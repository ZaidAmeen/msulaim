import { strict as assert } from "node:assert";
import { test } from "node:test";
import { shouldQueueBeforeSave } from "./offline-queue";

test("new saves wait behind earlier queued work", () => {
  assert.equal(shouldQueueBeforeSave(false, 0), true);
  assert.equal(shouldQueueBeforeSave(true, 1), true);
  assert.equal(shouldQueueBeforeSave(true, 0), false);
});