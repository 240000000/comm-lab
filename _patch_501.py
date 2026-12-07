import io
import re

p = "src/content/exchange-points.ts"
s = io.open(p, encoding="utf-8").read()

# 1) 类型补 force
old = """  overwrite?: boolean;
  /** 留痕时间；缺省现在。测试要固定值就传一个。 */
  at?: Date | number | string;"""
new = """  overwrite?: boolean;
  /** 覆盖本地改过的点时再要一次确认；不给就报错。 */
  force?: boolean;
  /** 留痕时间；缺省现在。测试要固定值就传一个。 */
  at?: Date | number | string;"""
assert old in s, "force anchor"
s = s.replace(old, new)

# 2) 文档口径
s = s.replace(
    "默认加数字后缀另立一屏（overwrite 时才覆盖）",
    "默认改用「来源包标签」另立一屏（overwrite 时才覆盖）；同一来源还撞就报错",
)

# 3) importedFrom.at 落成字符串
n = s.count("at: options.at }")
assert n == 2, f"裸 at 数量 {n}"
s = s.replace("at: options.at }", "at: isoTime(options.at ?? Date.now()) }")

# 4) 撞车消歧
pat = re.compile(
    r"    let candidate = base;\n    let suffix = 2;\n    while \(points\.some\(\(point\) => point\.id === candidate\)\) candidate = `\$\{base\}-\$\{suffix\+\+\}`;"
)
new_block = """    let candidate = base;
    if (points.some((point) => point.id === candidate)) {
      candidate = `${base}-${labelOf(bundle.source.packId)}`;
      const clash = points.find((point) => point.id === candidate);
      if (clash) {
        throw new Error(
          `id 撞车：来源 ${bundle.source.packId} 的 ${incoming.id} 归一化后是 ${base}，加来源标签后又和包内 ${clash.id} 撞上；请先在来源里改名`,
        );
      }
    }"""
assert pat.search(s), "fresh loop anchor"
s = pat.sub(lambda _m: new_block, s, count=1)

# 5) labelOf
anchor = "/**\n * 算一份导入计划"
assert anchor in s
s = s.replace(
    anchor,
    """/** 来源包 id 压成 id 里能用的标签；撞车消歧用它。 */
const labelOf = (packId: string): string =>
  packId
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "source";

"""
    + anchor,
    1,
)

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("exchange-points.ts ok")

# 6) R267
p2 = "docs/criteria/R267-内容包规范.md"
t = io.open(p2, encoding="utf-8").read()
row_old = "| 20（抽样定理、矩形卷积、一阶低通、矩形脉冲频谱、方波谐波、调幅边带、RC 噪声谱、线性相位、阶跃上升时间、群时延、正弦稳态、调频带宽、微分器、两级级联、包络检波、三次谐波失真、帕塞瓦尔功率、噪声带宽、有效值与峰值因子、互相关测延迟） |"
row_new = "| 25（抽样定理、矩形卷积、一阶低通、矩形脉冲频谱、方波谐波、调幅边带、RC 噪声谱、线性相位、阶跃上升时间、群时延、正弦稳态、调频带宽、微分器、两级级联、包络检波、三次谐波失真、帕塞瓦尔功率、噪声带宽、有效值与峰值因子、互相关测延迟、零阶保持不是理想重建、补零不能让两条谱线分开、阶数每加一滚降陡一倍、阻尼比决定阶跃晃几下、上升沿吃掉多少码元） |"
assert row_old in t, "R267 anchor"
t = t.replace(row_old, row_new)
io.open(p2, "w", encoding="utf-8", newline="\n").write(t)
print("R267 ok")

# 7) README
p3 = "README.md"
r = io.open(p3, encoding="utf-8").read()
old = "只导出几个知识点为 `commlab-points` 交换文件，默认占位符化、去掉来源。"
new = "只导出几个知识点为 `commlab-points` 交换文件：参数值原样打包，导入端用 `importedFrom` 记来源。"
assert old in r, "README anchor"
r = r.replace(old, new)
io.open(p3, "w", encoding="utf-8", newline="\n").write(r)
print("README ok")
