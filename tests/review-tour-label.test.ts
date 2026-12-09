import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("评语页的导览链接标签与实际片长一致（半分钟）", () => {
  const page = readFileSync("src/labs/ReviewPage.tsx", "utf8")
  assert.match(page, /半分钟导览/)
  assert.doesNotMatch(page, /三十四秒/)
  assert.doesNotMatch(page, /十几秒/)
})
