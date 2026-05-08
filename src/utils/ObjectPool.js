export class ObjectPool {
  constructor(factory, reset) {
    this.factory = factory;
    this.reset = reset;
    this.items = [];
  }

  acquire() {
    const item = this.items.find((entry) => !entry.active);
    if (item) {
      item.active = true;
      return item;
    }
    const created = this.factory();
    created.active = true;
    this.items.push(created);
    return created;
  }

  release(item) {
    item.active = false;
    this.reset(item);
  }

  forEachActive(callback) {
    for (const item of this.items) {
      if (item.active) callback(item);
    }
  }
}
