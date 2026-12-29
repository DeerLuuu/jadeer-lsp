'use strict';

// Jadeer pre-LSP toolkit: the single source of truth for language data.
// Everything in this file is plain data so the rest of the core (and later an
// LSP server) can consume it without touching vscode.
//
// Contract: docs/JADEER_VSCODE_TOOLKIT_CONTRACT.md §4.1.

/** All Jadeer keywords (control / exception / declaration / word operators / constants). */
const KEYWORDS = [
  'if', 'elif', 'else', 'for', 'while', 'break', 'continue',
  'return', 'pass', 'match', 'case', 'with',
  'try', 'except', 'finally', 'raise',
  'var', 'func', 'class', 'extends', 'uses', 'signal', 'const',
  'static', 'enum', 'trait', 'abstract', 'interface', 'implements',
  'import', 'from', 'as',
  'and', 'or', 'not', 'in', 'is', 'await', 'async', 'out',
  'true', 'false', 'null', 'self', 'super'
];

/** The 19 predefined exception classes. */
const EXCEPTIONS = [
  'BaseException', 'Exception', 'ValueError', 'TypeError', 'KeyError',
  'IndexError', 'RuntimeError', 'StopIteration', 'ZeroDivisionError',
  'FileNotFoundError', 'OSError', 'TimeoutError', 'ConnectionError',
  'PermissionError', 'NotImplementedError', 'AssertionError',
  'AttributeError', 'NameError', 'EOFError'
];

// Implemented types only. Deliberately excludes Object/LLM/Tensor and the
// unimplemented math/LLM pseudo-types (Vector, Transform, Color, ...).
const BASE_TYPES = [
  'int', 'float', 'bool', 'String', 'void', 'any', 'Array',
  'Dictionary', 'Tuple', 'Set', 'Range', 'Callable', 'Task'
];

// `std.async.CancelledError` is a type, but only reachable through the
// std.async namespace. It is kept qualified in TYPES so it never leaks into
// top-level completion.
const TYPES = BASE_TYPES.concat(EXCEPTIONS, ['std.async.CancelledError']);

/** Builtin functions. ApiEntry: { name, namespace, signature, insert, doc }. */
const BUILTIN_FUNCTIONS = [
  {
    name: 'print',
    namespace: 'builtin',
    signature: 'print(...)',
    insert: 'print(${1:value})',
    doc: '内建函数：把参数按单值格式化规则打印到标准输出并换行。'
  },
  {
    name: 'len',
    namespace: 'builtin',
    signature: 'len(x)',
    insert: 'len(${1:value})',
    doc: '内建函数：返回 Array/Tuple/Dictionary/Set/String/Range 的长度。'
  },
  {
    name: 'assert',
    namespace: 'builtin',
    signature: 'assert(cond, msg?)',
    insert: 'assert(${1:condition}, ${2:message})',
    doc: '内建函数：条件为假时抛出 AssertionError；可选的 msg 作为错误消息。'
  },
  {
    name: 'range',
    namespace: 'builtin',
    signature: 'range(stop) | range(start, stop)',
    insert: 'range(${1:stop})',
    doc: '内建函数：立即产生从 start（默认 0）到 stop（不含）的整数 Array，步长固定为 1。只接受 1–2 个位置实参；需要步长或大范围惰性遍历时请用 `Range(start, stop, step)`。'
  },
  {
    name: 'abs',
    namespace: 'builtin',
    signature: 'abs(x) -> T',
    insert: 'abs(${1:x})',
    doc: '内建函数：返回 int 或 float 的绝对值，结果与实参同类型。'
  },
  {
    name: 'min',
    namespace: 'builtin',
    signature: 'min(a, b, ...) -> T',
    insert: 'min(${1:a}, ${2:b})',
    doc: '内建函数：返回至少 2 个同类型（同为 int 或同为 float）实参中的最小值；相等时取先出现者。'
  },
  {
    name: 'max',
    namespace: 'builtin',
    signature: 'max(a, b, ...) -> T',
    insert: 'max(${1:a}, ${2:b})',
    doc: '内建函数：返回至少 2 个同类型（同为 int 或同为 float）实参中的最大值；相等时取先出现者。'
  },
  {
    name: 'prompt',
    namespace: 'builtin',
    signature: 'prompt(template)',
    insert: 'prompt("${1:template}")',
    doc: '上下文关键字（模板调用）：`prompt("Hello {name}")` 返回 String。参数必须恰好是一个字符串字面量，`{expr}` 按当前作用域求值，`{{` / `}}` 为字面量花括号。'
  }
];

const STD_NAMESPACES = { std: ['fs', 'env', 'io', 'time', 'text', 'num', 'bytes', 'json', 'path', 'process', 'log', 'random', 'async'] };

/** Standard-library members keyed by full namespace. ApiEntry[] per namespace. */
const STD_APIS = {
  'std.fs': [
    { name: "read_text", namespace: "std.fs", signature: "read_text(path: String) -> String", insert: "read_text(${1:path})", doc: "读取整个文本文件；内容必须是合法 UTF-8" },
    { name: "write_text", namespace: "std.fs", signature: "write_text(path: String, text: String) -> void", insert: "write_text(${1:path}, ${2:text})", doc: "写入文本文件；覆盖已有内容，不自动创建父目录" },
    { name: "read_bytes", namespace: "std.fs", signature: "read_bytes(path: String) -> Array[int]", insert: "read_bytes(${1:path})", doc: "读取文件原始字节，每项为 `0..255`" },
    { name: "write_bytes", namespace: "std.fs", signature: "write_bytes(path: String, data: Array[int]) -> void", insert: "write_bytes(${1:path}, ${2:data})", doc: "写入 `Array[int]`；元素须为 `0..255`，先整体校验再写文件" },
    { name: "list_dir", namespace: "std.fs", signature: "list_dir(path: String) -> Array[String]", insert: "list_dir(${1:path})", doc: "目录条目名（无路径前缀、无 `.`/`..`、含隐藏项）；顺序是 OS 枚举顺序，**不排序**；缺失或非目录报 `HostNotFound`" },
    { name: "exists", namespace: "std.fs", signature: "exists(path: String) -> bool", insert: "exists(${1:path})", doc: "跟随符号链接检查；缺失或悬空链接返回 `false`，不报错" },
    { name: "is_dir", namespace: "std.fs", signature: "is_dir(path: String) -> bool", insert: "is_dir(${1:path})", doc: "跟随符号链接；存在且是目录返回 `true`，否则 `false`" },
    { name: "is_file", namespace: "std.fs", signature: "is_file(path: String) -> bool", insert: "is_file(${1:path})", doc: "跟随符号链接；存在且不是目录返回 `true`，否则 `false`" },
    { name: "mkdir", namespace: "std.fs", signature: "mkdir(path: String, recursive: bool = false) -> void", insert: "mkdir(${1:path}, ${2:recursive})", doc: "建目录；`recursive=false` 要求父目录已存在，且目标已存在即失败；`true` 时逐级创建，目标已是目录则无事发生，目标是文件则失败" },
    { name: "remove", namespace: "std.fs", signature: "remove(path: String) -> void", insert: "remove(${1:path})", doc: "删除常规文件、**空目录**或符号链接/联接本身（不跟随链接目标）；非空目录失败；不递归" },
    { name: "rename", namespace: "std.fs", signature: "rename(from: String, to: String) -> void", insert: "rename(${1:from}, ${2:to})", doc: "同卷重命名/移动；不覆盖已有目录；目标已有文件时仅当源也是文件才覆盖；跨卷失败（不回退复制）；`from == to` 时若存在则无事发生，不存在报 `HostNotFound`" },
    { name: "temp_dir", namespace: "std.fs", signature: "temp_dir() -> String", insert: "temp_dir()", doc: "操作系统临时目录的路径（只返回路径，不创建任何东西）" },
    { name: "temp_file", namespace: "std.fs", signature: "temp_file(prefix: String = \"jadeer-\") -> String", insert: "temp_file(${1:prefix})", doc: "在临时目录里独占创建一个空文件，返回它的路径；文件名是 `prefix` 加 16 位十六进制随机后缀" },
    { name: "temp_directory", namespace: "std.fs", signature: "temp_directory(prefix: String = \"jadeer-\") -> String", insert: "temp_directory(${1:prefix})", doc: "同上，创建的是空目录" },
    { name: "walk", namespace: "std.fs", signature: "walk(root: String, max_depth: int = -1) -> Array[String]", insert: "walk(${1:root}, ${2:max_depth})", doc: "列出 `root` 下的全部条目（相对 `root` 的路径）；`max_depth` 限制相对根的层数，`-1` 表示不限制" },
    { name: "copy_file", namespace: "std.fs", signature: "copy_file(from: String, to: String, overwrite: bool = false) -> void", insert: "copy_file(${1:from}, ${2:to}, ${3:overwrite})", doc: "复制常规文件；`overwrite=false` 时目标已存在则失败" },
    { name: "copy_tree", namespace: "std.fs", signature: "copy_tree(from: String, to: String, overwrite: bool = false) -> void", insert: "copy_tree(${1:from}, ${2:to}, ${3:overwrite})", doc: "递归复制整个目录；目标存在时合并，同名文件按 `overwrite` 决定是否覆盖" },
  ],
  'std.env': [
    { name: "args", namespace: "std.env", signature: "args() -> Array[String]", insert: "args()", doc: "启动程序时 `--` 之后传入的命令行参数（不含程序名，也不含 VM 选项）" },
    { name: "get", namespace: "std.env", signature: "get(name: String) -> String?", insert: "get(${1:name})", doc: "变量存在时返回值（空值是一个长度为 0 的 `String`），不存在时返回 `null`" },
    { name: "has", namespace: "std.env", signature: "has(name: String) -> bool", insert: "has(${1:name})", doc: "变量是否存在（空值也算存在）" },
    { name: "get_or", namespace: "std.env", signature: "get_or(name: String, default: String) -> String", insert: "get_or(${1:name}, ${2:default})", doc: "变量存在时返回值（包括空值），不存在时返回 `default`" },
  ],
  'std.io': [
    { name: "read_line", namespace: "std.io", signature: "read_line() -> String?", insert: "read_line()", doc: "从 stdin 读一行到 `\\n` 或 EOF：不含 `\\n`，`\\r\\n` 的 `\\r` 也去掉；立即 EOF 返回 `null`，没有换行结尾的最后一行仍返回内容" },
    { name: "read_all", namespace: "std.io", signature: "read_all() -> String", insert: "read_all()", doc: "读完 stdin 剩余的**全部**字节并校验 UTF-8；不转换换行（`\\r\\n` 原样保留）；EOF 返回 `\"\"`" },
    { name: "read_all_bytes", namespace: "std.io", signature: "read_all_bytes() -> Array[int]", insert: "read_all_bytes()", doc: "读完 stdin 剩余的全部原始字节（每项 `0..255`，不校验 UTF-8）；EOF 返回 `[]`" },
    { name: "write", namespace: "std.io", signature: "write(text: String) -> void", insert: "write(${1:text})", doc: "把 `text` 的 UTF-8 字节写到 stdout，不加换行" },
    { name: "write_line", namespace: "std.io", signature: "write_line(text: String) -> void", insert: "write_line(${1:text})", doc: "写到 stdout，并在末尾加 `\\n`" },
    { name: "write_err", namespace: "std.io", signature: "write_err(text: String) -> void", insert: "write_err(${1:text})", doc: "把 `text` 的 UTF-8 字节写到 stderr，不加换行" },
    { name: "write_err_line", namespace: "std.io", signature: "write_err_line(text: String) -> void", insert: "write_err_line(${1:text})", doc: "写到 stderr，并在末尾加 `\\n`" },
    { name: "write_bytes", namespace: "std.io", signature: "write_bytes(data: Array[int]) -> void", insert: "write_bytes(${1:data})", doc: "把 `Array[int]` 作为原始字节写到 stdout；元素须为 `0..255`，先整体校验再写出" },
    { name: "write_err_bytes", namespace: "std.io", signature: "write_err_bytes(data: Array[int]) -> void", insert: "write_err_bytes(${1:data})", doc: "同上，写到 stderr" },
    { name: "flush", namespace: "std.io", signature: "flush() -> void", insert: "flush()", doc: "刷新 stdout。" },
    { name: "flush_err", namespace: "std.io", signature: "flush_err() -> void", insert: "flush_err()", doc: "刷新 stderr。" },
  ],
  'std.time': [
    { name: "unix_ms", namespace: "std.time", signature: "unix_ms() -> int", insert: "unix_ms()", doc: "自 Unix epoch（1970-01-01T00:00:00Z）起的毫秒数，读取系统墙上时钟；会受系统时间调整影响，**不适合测量持续时间**" },
    { name: "monotonic_ms", namespace: "std.time", signature: "monotonic_ms() -> int", insert: "monotonic_ms()", doc: "单调增加的毫秒计数（Windows 为系统启动以来的毫秒数，POSIX 为 `CLOCK_MONOTONIC`）；起点没有约定，只应比较两次调用的差来测量持续时间" },
  ],
  'std.text': [
    { name: "utf8_bytes", namespace: "std.text", signature: "utf8_bytes(text: String) -> Array[int]", insert: "utf8_bytes(${1:text})", doc: "把 Unicode String 编码为 UTF-8 字节数组（0..255）；不会添加 BOM，空串返回空数组。" },
  ],
  'std.num': [
    { name: "float_bits", namespace: "std.num", signature: "float_bits(value: float) -> Array[int]", insert: "float_bits(${1:value})", doc: "返回 IEEE-754 binary64 的 8 字节小端位模式，逐位保留 ±0、NaN 载荷、Inf 与次正规数。" },
  ],
  'std.bytes': [
    { name: "concat", namespace: "std.bytes", signature: "concat(parts: Array[Array[int]]) -> Array[int]", insert: "concat(${1:parts})", doc: "把多个 `Array[int]` 按顺序拼接成一个**新数组**；输入数组不会被修改" },
    { name: "fnv1a64", namespace: "std.bytes", signature: "fnv1a64(data: Array[int]) -> int", insert: "fnv1a64(${1:data})", doc: "计算字节数组的 FNV-1a 64 位校验和，返回值是 64 位无符号数" },
  ],
  'std.json': [
    { name: "is_valid", namespace: "std.json", signature: "is_valid(text: String) -> bool", insert: "is_valid(${1:text})", doc: "文本是合法 JSON 时为 `true`；语法错误或超出限制时为 `false`，不抛错" },
    { name: "parse", namespace: "std.json", signature: "parse(text: String) -> any", insert: "parse(${1:text})", doc: "解析 JSON 文本；不合法时报 `HostBadArg`，超出限制报 `HostRange`" },
    { name: "kind", namespace: "std.json", signature: "kind(value: any) -> String", insert: "kind(${1:value})", doc: "值的种类：`\"null\"`、`\"bool\"`、`\"int\"`、`\"float\"`、`\"string\"`、`\"array\"`、`\"object\"`；其它值（类实例、函数值等）为 `\"other\"`" },
    { name: "is_null", namespace: "std.json", signature: "is_null(value: any) -> bool", insert: "is_null(${1:value})", doc: "是否为 JSON 的 `null`" },
    { name: "as_bool", namespace: "std.json", signature: "as_bool(value: any) -> bool", insert: "as_bool(${1:value})", doc: "取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上" },
    { name: "as_int", namespace: "std.json", signature: "as_int(value: any) -> int", insert: "as_int(${1:value})", doc: "取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上" },
    { name: "as_float", namespace: "std.json", signature: "as_float(value: any) -> float", insert: "as_float(${1:value})", doc: "取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上" },
    { name: "as_string", namespace: "std.json", signature: "as_string(value: any) -> String", insert: "as_string(${1:value})", doc: "取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上" },
    { name: "as_array", namespace: "std.json", signature: "as_array(value: any) -> Array[any]", insert: "as_array(${1:value})", doc: "取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上" },
    { name: "as_object", namespace: "std.json", signature: "as_object(value: any) -> Dictionary[String, any]", insert: "as_object(${1:value})", doc: "取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上" },
    { name: "stringify", namespace: "std.json", signature: "stringify(value: any) -> String", insert: "stringify(${1:value})", doc: "输出紧凑 JSON（无空格、无换行）；对象键按插入顺序" },
    { name: "stringify_pretty", namespace: "std.json", signature: "stringify_pretty(value: any, indent: int = 2) -> String", insert: "stringify_pretty(${1:value}, ${2:indent})", doc: "带换行与缩进的输出；`indent` 取 1–8" },
  ],
  'std.path': [
    { name: "separator", namespace: "std.path", signature: "separator() -> String", insert: "separator()", doc: "当前平台的分隔符：Windows 是 `\\`，POSIX 是 `/`" },
    { name: "join", namespace: "std.path", signature: "join(parts: Array[String]) -> String", insert: "join(${1:parts})", doc: "用分隔符连接各段并归一化；空段被跳过" },
    { name: "normalize", namespace: "std.path", signature: "normalize(path: String) -> String", insert: "normalize(${1:path})", doc: "消解 `.` 与 `..`（不越过根）、合并连续分隔符、去掉末尾分隔符" },
    { name: "basename", namespace: "std.path", signature: "basename(path: String) -> String", insert: "basename(${1:path})", doc: "最后一段" },
    { name: "dirname", namespace: "std.path", signature: "dirname(path: String) -> String", insert: "dirname(${1:path})", doc: "去掉最后一段后的目录部分；没有目录时是 `.`" },
    { name: "extname", namespace: "std.path", signature: "extname(path: String) -> String", insert: "extname(${1:path})", doc: "最后一个扩展名（含 `.`）；没有扩展名时是空串" },
    { name: "stem", namespace: "std.path", signature: "stem(path: String) -> String", insert: "stem(${1:path})", doc: "最后一段去掉 `extname`" },
    { name: "is_absolute", namespace: "std.path", signature: "is_absolute(path: String) -> bool", insert: "is_absolute(${1:path})", doc: "是否绝对路径" },
    { name: "relative", namespace: "std.path", signature: "relative(from: String, to: String) -> String", insert: "relative(${1:from}, ${2:to})", doc: "从 `from` 到 `to` 的相对路径" },
  ],
  'std.process': [
    { name: "run", namespace: "std.process", signature: "run(argv, cwd = null, env = null, stdin = null, timeout_ms = 0) -> Tuple[int, bool, String, String]", insert: "run(${1:argv}, ${2:cwd}, ${3:env}, ${4:stdin}, ${5:timeout_ms})", doc: "启动并等待结束，捕获文本输出" },
    { name: "run_bytes", namespace: "std.process", signature: "run_bytes(argv, cwd = null, env = null, stdin = null, timeout_ms = 0) -> Tuple[int, bool, Array[int], Array[int]]", insert: "run_bytes(${1:argv}, ${2:cwd}, ${3:env}, ${4:stdin}, ${5:timeout_ms})", doc: "同上，`stdin` 与输出都是原始字节" },
  ],
  'std.log': [
    { name: "trace", namespace: "std.log", signature: "trace(module: String, message: String, fields = null) -> void", insert: "trace(${1:module}, ${2:message}, ${3:fields})", doc: "用默认日志器写一条记录" },
    { name: "debug", namespace: "std.log", signature: "debug(module: String, message: String, fields = null) -> void", insert: "debug(${1:module}, ${2:message}, ${3:fields})", doc: "用默认日志器写一条记录" },
    { name: "info", namespace: "std.log", signature: "info(module: String, message: String, fields = null) -> void", insert: "info(${1:module}, ${2:message}, ${3:fields})", doc: "用默认日志器写一条记录" },
    { name: "warn", namespace: "std.log", signature: "warn(module: String, message: String, fields = null) -> void", insert: "warn(${1:module}, ${2:message}, ${3:fields})", doc: "用默认日志器写一条记录" },
    { name: "error", namespace: "std.log", signature: "error(module: String, message: String, fields = null) -> void", insert: "error(${1:module}, ${2:message}, ${3:fields})", doc: "用默认日志器写一条记录" },
    { name: "log", namespace: "std.log", signature: "log(logger: int, level: String, module: String, message: String, fields = null) -> void", insert: "log(${1:logger}, ${2:level}, ${3:module}, ${4:message}, ${5:fields})", doc: "用指定日志器写一条记录；`level` 取 `\"trace\"`、`\"debug\"`、`\"info\"`、`\"warn\"`、`\"error\"`" },
    { name: "default_logger", namespace: "std.log", signature: "default_logger() -> int", insert: "default_logger()", doc: "返回默认日志器的句柄（`1`）" },
    { name: "create", namespace: "std.log", signature: "create(sink: String, path: String, level: String) -> int", insert: "create(${1:sink}, ${2:path}, ${3:level})", doc: "新建日志器并返回句柄：`sink` 是 `\"stdout\"`、`\"stderr\"` 或 `\"file\"`（写文件时 `path` 是日志文件，追加写入）" },
    { name: "set_level", namespace: "std.log", signature: "set_level(logger: int, level: String) -> void", insert: "set_level(${1:logger}, ${2:level})", doc: "修改阈值；阈值可以是五个级别之一或 `\"off\"`" },
    { name: "close", namespace: "std.log", signature: "close(logger: int) -> void", insert: "close(${1:logger})", doc: "关闭日志器；重复关闭无害" },
  ],
  'std.random': [
    { name: "seed", namespace: "std.random", signature: "seed(seed: int) -> void", insert: "seed(${1:seed})", doc: "用给定的种子重新播种" },
    { name: "randomize", namespace: "std.random", signature: "randomize() -> int", insert: "randomize()", doc: "用操作系统的随机源播种，并返回所用的种子（保存它即可复现）" },
    { name: "next_u64", namespace: "std.random", signature: "next_u64() -> int", insert: "next_u64()", doc: "0 到 2⁶⁴−1 之间的整数" },
    { name: "next_int", namespace: "std.random", signature: "next_int(bound: int) -> int", insert: "next_int(${1:bound})", doc: "`[0, bound)` 内的整数；`bound` 至少为 1" },
    { name: "next_range", namespace: "std.random", signature: "next_range(lo: int, hi: int) -> int", insert: "next_range(${1:lo}, ${2:hi})", doc: "`[lo, hi)` 内的整数；`hi` 必须大于 `lo`" },
    { name: "next_float", namespace: "std.random", signature: "next_float() -> float", insert: "next_float()", doc: "`[0.0, 1.0)` 内的浮点数" },
    { name: "next_bool", namespace: "std.random", signature: "next_bool() -> bool", insert: "next_bool()", doc: "`true` 或 `false` 各占一半" },
    { name: "choice", namespace: "std.random", signature: "choice(xs: Array[any]) -> any", insert: "choice(${1:xs})", doc: "随机取一个元素（返回原元素的引用）；空数组报 `HostRange`" },
    { name: "shuffle", namespace: "std.random", signature: "shuffle(xs: Array[any]) -> void", insert: "shuffle(${1:xs})", doc: "原地把数组打乱；长度为 0 或 1 时不消耗随机数" },
  ],
  'std.async': [
    { name: "CancelledError", namespace: "std.async", signature: "CancelledError", insert: "CancelledError", doc: "`std.async.CancelledError`：直接继承 BaseException（不是 Exception 子类），`except Exception` 不会捕获它。" },
    { name: "spawn", namespace: "std.async", signature: "spawn[T](task: Task[T]) -> void", insert: "spawn[${1:T}](${2:task})", doc: "把一个**待处理**的任务排进就绪队列，不等待它；类型实参必须显式写出；任务不是待处理状态时抛可捕获的 `TypeError`" },
    { name: "sleep", namespace: "std.async", signature: "sleep(ms: int) -> Task[void]", insert: "sleep(${1:ms})", doc: "创建一个定时器任务；`await` 它会在 `ms` 毫秒的**虚拟时间**到期后继续，不会真的等待" },
    { name: "yield_now", namespace: "std.async", signature: "yield_now() -> Task[void]", insert: "yield_now()", doc: "创建一个立即让出的任务；`await` 它会让此刻已就绪的其它任务先运行" },
  ],
};

/** Container / signal methods. MethodEntry: { name, owner, signature, insert, doc }. */
const CONTAINER_METHODS = [
  { name: 'append', owner: 'Array', signature: 'append(v)', insert: 'append(${1:value})', doc: '向 Array 追加一个元素。' },
  { name: 'pop', owner: 'Array', signature: 'pop() -> T', insert: 'pop()', doc: '移除并返回 Array 的最后一个元素；空数组在运行期报错。' },
  { name: 'get', owner: 'Dictionary', signature: 'get(k, default) -> V', insert: 'get(${1:key}, ${2:default})', doc: '读取 Dictionary 的值；键缺失时返回 default。' },
  { name: 'keys', owner: 'Dictionary', signature: 'keys() -> Array[K]', insert: 'keys()', doc: '返回 Dictionary 的全部键（插入顺序）的 Array。' },
  { name: 'values', owner: 'Dictionary', signature: 'values() -> Array[V]', insert: 'values()', doc: '返回 Dictionary 的全部值（插入顺序）的 Array。' },
  { name: 'add', owner: 'Set', signature: 'add(v)', insert: 'add(${1:value})', doc: '向 Set 添加一个元素。' },
  { name: 'remove', owner: 'Set', signature: 'remove(v) -> bool', insert: 'remove(${1:value})', doc: '从 Set 移除元素；存在并被移除时返回 true。' },
  { name: 'split', owner: 'String', signature: 'split(sep) -> Array[String]', insert: 'split(${1:sep})', doc: '按分隔符 sep 切分 String，返回 Array[String]。' },
  { name: 'trim', owner: 'String', signature: 'trim() -> String', insert: 'trim()', doc: '去除 String 首尾空白，返回新 String。' },
  { name: 'starts_with', owner: 'String', signature: 'starts_with(prefix) -> bool', insert: 'starts_with(${1:prefix})', doc: '判断 String 是否以 prefix 开头。' },
  { name: 'ends_with', owner: 'String', signature: 'ends_with(suffix) -> bool', insert: 'ends_with(${1:suffix})', doc: '判断 String 是否以 suffix 结尾。' },
  { name: 'emit', owner: 'signal', signature: 'emit(args...)', insert: 'emit(${1:args})', doc: 'signal 操作：按声明参数同步触发所有已连接处理器（协程处理器进入就绪队列）。' },
  { name: 'connect', owner: 'signal', signature: 'connect(handler)', insert: 'connect(${1:handler})', doc: 'signal 操作：连接一个 Callable 处理器；同一处理器重复连接只生效一次。' },
  { name: 'disconnect', owner: 'signal', signature: 'disconnect(handler)', insert: 'disconnect(${1:handler})', doc: 'signal 操作：移除首个匹配的连接。' },
  { name: 'is_connected', owner: 'signal', signature: 'is_connected(handler) -> bool', insert: 'is_connected(${1:handler})', doc: 'signal 操作：判断处理器当前是否已连接。' }
];

/** The only implemented annotations. `@prompt` is NOT an annotation. */
const ANNOTATIONS = ['@export', '@tool'];

const KEYWORD_DOCS = {
  if: '条件分支：`if cond:`（可接 `elif` / `else`）。',
  elif: '`if` 的补充条件分支：`elif cond:`。',
  else: '`if` / `try` / `for` / `while` 的 else 分支。',
  for: '遍历容器、Range 或 String：`for item in items:`。',
  while: '条件循环：`while cond:`。',
  break: '跳出最内层循环（`for` / `while`）。',
  continue: '跳过本次循环剩余部分，进入下一次迭代。',
  return: '从函数返回值：`return expr`；void 函数可写 `return`。',
  pass: '空语句占位，不做任何事。',
  match: '模式匹配：`match value:` 后接 `case` 分支（含枚举/序列/类模式与穷尽性检查）。',
  case: '`match` 的一个模式分支：`case Pattern:`（可带守卫）。',
  with: '上下文管理：`with expr as name:`，进入/退出时调用协议的 `_enter` / `_exit`。',
  try: '异常处理块开始：`try:`，后接 `except` / `else` / `finally`。',
  except: '异常捕获分支：`except ValueError as e:`；`except Exception` 捕获 Exception 子树。',
  finally: '收尾块：无论正常返回还是异常都会执行。',
  raise: '抛出异常，例如 `raise ValueError.new("bad")`。',
  var: '变量/字段声明，必须带显式类型注解：`var x: int = 1`。',
  func: '函数或方法声明：`func name(args) -> ReturnType:`；方法无体（无冒号）时是抽象方法。',
  class: '类声明：`class Name:`；支持 `extends` 单继承、`implements` 接口、`uses` trait。',
  extends: '声明类的基类，写在类体开头的独立行：`extends Base`。',
  uses: '在类/抽象类/trait 中混入一个 trait，写在类体开头的独立行：`uses Trait`。',
  signal: 'signal 事件声明（只能在类/抽象类/trait/interface 中）：`signal name(params)`；用 `emit` / `connect` / `disconnect` / `is_connected` 操作。',
  const: '编译期常量声明，必须有类型注解与常量初始化器：`const NAME: int = 10`。',
  static: '静态成员修饰符：`static func` / `static var` / `static const` 属于类型而非实例。',
  enum: '枚举声明：`enum Color { RED, GREEN = 3, BLUE }`；成员按声明顺序获得整数值。',
  trait: 'trait 声明：`trait Name:`；通过 `uses` 把成员复制混入类（不是类型）。',
  abstract: '抽象类修饰符：`abstract class Shape:`；抽象方法写成无冒号无函数体的头行。',
  interface: 'interface 声明：`interface Name:`；类用 `implements` 实现，成员方法无函数体。',
  implements: '声明类实现的接口，写在类体开头的独立行：`implements I, J`。',
  import: '模块导入关键字；推荐写法 `from utils import add`。',
  from: '模块导入的起点：`from std.fs import read_text, write_text` / `from utils import add`。',
  as: '别名或类型转换：`except ValueError as e`、`from utils import add as plus`、`value as Type`。',
  and: '逻辑与（短路求值）。',
  or: '逻辑或（短路求值）。',
  not: '逻辑非；也用于 `not in` / `is not`。',
  in: '成员测试或 for 遍历关键字：`x in xs` / `for x in xs:` / `not in`。',
  is: '身份/类型测试：`value is Type`、`value is not null`、`x is Trait`。',
  await: '挂起当前任务，等待 Task 完成并交付结果：`var x: int = await task`；只能出现在异步（含 await 的）调用图内。',
  async: '异步函数/方法修饰符：`async func name(...)`；异步函数体可包含 await，返回 Task[T]。',
  out: '输出参数修饰符：`func f(out x: int)`；调用处也写 `out`，用于带回额外结果。',
  true: 'bool 字面量 true。',
  false: 'bool 字面量 false。',
  null: '空值字面量；用于 `T?` 可空类型。',
  self: '当前实例的引用；在方法体中访问本类字段、方法与 signal。',
  super: '基类子对象引用：`super.method(...)`、`super._init(...)`；只能在类方法中使用。'
};

const TYPE_DOCS = {
  int: '`int`：任意精度整数（BigInt）。字面量支持十/十六/二/八进制与 `_` 分隔；`/` 产生 float，整数除法用 `//`。',
  float: '`float`：双精度浮点数。',
  bool: '`bool`：`true` / `false`。',
  String: '`String`：不可变 Unicode 字符串（UTF-8 存储）；支持 `len`、下标、`+`、`==`、`in`、遍历及 split/trim/starts_with/ends_with 等方法。',
  void: '`void`：函数无返回值。',
  any: '`any`：动态类型，只读动态面；公开 API 不能使用 any（AnyNotAllowed）。',
  Array: '`Array[T]`：可变数组容器（引用语义）；`append(v)` / `pop() -> T`；下标从 0 开始。',
  Dictionary: '`Dictionary[K, V]`：插入有序哈希字典；`get(k, default)` / `keys()` / `values()`；键必须可哈希。',
  Tuple: '`Tuple[T1, T2, ...]`：不可变定长元组；`Tuple[T, ...]` 为变长同类型，`Tuple[]` 为空元组。',
  Set: '`Set[T]`：插入有序集合；`add(v)` / `remove(v) -> bool`；元素必须可哈希。',
  Range: '`Range`：整数范围值；通常由 `range(...)` 产生，可 `len`、可迭代。',
  Callable: '`Callable`：可调用值（函数引用 / 绑定方法）；可通过函数名或 `obj.method` 取得。',
  Task: '`Task[T]`：可等待的任务值；由含 await 的调用、`async func` 返回值或 `std.async.spawn[T]` 产生。',
  BaseException: '预置异常根类 `BaseException`；可捕获最广。',
  Exception: '预置异常基类 `Exception`；其子类可用 `except Exception` 统一捕获。',
  ValueError: '预置异常类 `ValueError`：值不合法。',
  TypeError: '预置异常类 `TypeError`：类型不匹配。',
  KeyError: '预置异常类 `KeyError`：字典缺失键。',
  IndexError: '预置异常类 `IndexError`：下标越界。',
  RuntimeError: '预置异常类 `RuntimeError`：一般运行期错误。',
  StopIteration: '预置异常类 `StopIteration`：迭代结束。',
  ZeroDivisionError: '预置异常类 `ZeroDivisionError`：整数除零。',
  FileNotFoundError: '预置异常类 `FileNotFoundError`：文件不存在。',
  OSError: '预置异常类 `OSError`：I/O 错误家族。',
  TimeoutError: '预置异常类 `TimeoutError`：超时。',
  ConnectionError: '预置异常类 `ConnectionError`：连接失败。',
  PermissionError: '预置异常类 `PermissionError`：权限不足。',
  NotImplementedError: '预置异常类 `NotImplementedError`：未实现。',
  AssertionError: '预置异常类 `AssertionError`：`assert` 失败。',
  AttributeError: '预置异常类 `AttributeError`：属性不存在。',
  NameError: '预置异常类 `NameError`：名字未定义。',
  EOFError: '预置异常类 `EOFError`：输入提前结束。',
  'std.async.CancelledError': '`std.async.CancelledError`：直接继承 BaseException（不是 Exception 子类），取消相关错误类型。'
};

// API_DOCS covers every builtin / std / container / signal operation, keyed by
// the member name (type-only members such as CancelledError included).
const API_DOCS = {};
for (const entry of BUILTIN_FUNCTIONS) API_DOCS[entry.name] = entry.doc;
for (const ns of Object.keys(STD_APIS)) {
  for (const entry of STD_APIS[ns]) API_DOCS[entry.name] = entry.doc;
}
for (const entry of CONTAINER_METHODS) API_DOCS[entry.name] = entry.doc;

module.exports = {
  KEYWORDS,
  TYPES,
  EXCEPTIONS,
  BUILTIN_FUNCTIONS,
  STD_NAMESPACES,
  STD_APIS,
  CONTAINER_METHODS,
  ANNOTATIONS,
  KEYWORD_DOCS,
  TYPE_DOCS,
  API_DOCS
};
