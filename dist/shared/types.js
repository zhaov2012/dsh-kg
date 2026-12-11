/**
 * shared/types.ts —— 跨半共享的类型契约（T-022）
 *
 * 约定：本文件只放**类型**，无运行时导出。
 * - host/server/adapters 可用运行时 import（tsc 直接擦除）
 * - client 半必须用 `import type`（verbatimModuleSyntax 保证完全擦除，
 *   使 client.ts 编译产物仍是纯脚本 combo 格式，不产生任何 import 语句）
 *
 * 修改本文件 = 修改跨端契约，必须同步：server 实现 / client 消费 / smoke 断言。
 */
export {};
