import { chatPreview, messageCursor, roomKey } from "./chat.js";

// One instance per signed-in account. Only message cursors go to disk.
export function createChatPreviews(uid, storage, listen, publish) {
  const rooms = new Map();

  function watch(plan) {
    const key = roomKey(plan);
    let room = rooms.get(key);
    if (!room) {
      const storageKey = "lepax:chat:seen:" + uid + ":" + key;
      room = { refs: 0, storageKey };
      rooms.set(key, room);
      const update = () => {
        if (rooms.get(key) !== room) return;
        publish(key, chatPreview(room.row, uid, room.seen));
      };
      storage
        .getItem(storageKey)
        .catch(() => null)
        .then((seen) => {
          // Opening a room can beat the initial disk read.
          if (room.seen === undefined) {
            room.seen = seen;
            if (room.row) update();
          }
        });
      room.stop = listen(plan, (row) => {
        room.row = row;
        update();
      });
    }
    room.refs++;
    return () => {
      if (--room.refs) return;
      room.stop();
      rooms.delete(key);
      publish(key, null);
    };
  }

  function markRead(key, row) {
    const room = rooms.get(key);
    const cursor = messageCursor(row);
    if (!room || !cursor || cursor <= (room.seen || "")) return;
    room.seen = cursor;
    publish(key, chatPreview(room.row, uid, cursor));
    storage.setItem(room.storageKey, cursor).catch(() => {});
  }

  return { watch, markRead };
}
