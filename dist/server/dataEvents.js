const subscribers = [];
let cacheRef = null;
/** 绑定统一缓存门面（http.buildDomains 装配时调用一次；换根重绑不累积订阅者） */
export function bindCache(cache) {
    cacheRef = cache;
}
/** 注册本地缓存清理器（模块装配期调用一次） */
export function subscribeDataEvents(sub) {
    if (!sub || typeof sub.clear !== 'function')
        return;
    if (subscribers.some(s => s.name === sub.name))
        return; // 幂等（热重载重复装配不累积）
    subscribers.push(sub);
}
/**
 * 广播数据变更（**所有写入路径的单一触发点**）。
 *
 * @param entity 变了什么（question / paper / knowledge / relation / source / user）
 * @param reason 人类可读原因（进日志与白盒；如 'rebuild' / 'domain-ingest:paper'）
 * @returns 受影响摘要（清掉的缓存键数 + 通知的订阅者数），供白盒与测试断言
 */
export function emitDataChanged(entity, reason = '') {
    let clearedKeys = 0;
    try {
        if (cacheRef)
            clearedKeys = cacheRef.invalidateDomain(entity);
    }
    catch { /* 缓存失效失败降级为「下次重算」，不影响写入 */ }
    let notified = 0;
    for (const s of subscribers) {
        try {
            s.clear(entity, reason);
            notified++;
        }
        catch { /* 单个订阅者异常不影响其它 */ }
    }
    return { clearedKeys, notified };
}
/** 订阅者清单（白盒：能看到「哪些模块在自己的本地缓存」） */
export function dataEventSubscribers() {
    return subscribers.map(s => s.name);
}
/** 测试隔离：清空订阅者与门面绑定（不触碰缓存内容） */
export function resetDataEvents() {
    subscribers.length = 0;
    cacheRef = null;
}
