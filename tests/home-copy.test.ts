import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(process.cwd(), "public", "content");

function totals(): { books: number; courses: number; points: number } {
  let books = 0;
  let points = 0;
  const courses = new Set<string>();
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(root, entry.name, "course.json");
    let course: { course?: string; points?: unknown[] };
    try {
      course = JSON.parse(readFileSync(file, "utf8")) as typeof course;
    } catch {
      continue;
    }
    books += 1;
    points += (course.points ?? []).length;
    if (course.course) courses.add(course.course);
  }
  return { books, courses: courses.size, points };
}

test("首页 hero 的计数与内容包一致", () => {
  const { books, courses, points } = totals();
  assert.equal(books, 7, "书架上的教材数变了，首页「七本教材」要跟着改");
  assert.equal(courses, 5, "课程数变了，首页「五门课」要跟着改");
  assert.equal(points, 477, "知识点总数变了，首页「467 个知识点」要跟着改");

  const app = readFileSync(join(process.cwd(), "src", "App.tsx"), "utf8");
  assert.ok(app.includes("七本教材、五门课、477 个知识点"), "首页 lede 的计数与内容包不一致");
});

test("首页 hero-note 的分项数字与内容包一致", () => {
  const app = readFileSync(join(process.cwd(), "src", "App.tsx"), "utf8");
  assert.ok(app.includes("13 章、167 个知识点"), "通信原理的分项数应与 README 的 167 一致");
  assert.ok(app.includes("电路分析五十个点、数字图像处理五十个点，MIT 6.003 五十个点"), "其余三本的分项点数不该写错");
  assert.ok(!app.includes("267 个知识点"), "267 是旧数字，应为 167");
});
