const notificationTime = (notification) => {
  const timestamp = new Date(notification.createdAt || 0).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

export const collectCustomerNotifications = (orders = []) => {
  const notifications = new Map();
  for (const order of orders) {
    for (const notification of order.notifications || []) {
      if (!notification.id || notifications.has(notification.id)) continue;
      notifications.set(notification.id, {
        ...notification,
        onlineOrder: notification.onlineOrder || { id: order.id, orderNo: order.orderNo }
      });
    }
  }
  return [...notifications.values()].sort((a, b) => (
    notificationTime(b) - notificationTime(a) || String(b.id).localeCompare(String(a.id))
  ));
};

export const pageCustomerNotifications = (notifications, cursor) => {
  const cursorIndex = cursor ? notifications.findIndex((item) => item.id === cursor) : -1;
  const start = !cursor ? 0 : cursorIndex < 0 ? notifications.length : cursorIndex + 1;
  const items = notifications.slice(start, start + 6);
  const hasMore = start + items.length < notifications.length;
  return {
    items,
    hasMore,
    nextCursor: hasMore ? items[items.length - 1]?.id || null : null
  };
};
