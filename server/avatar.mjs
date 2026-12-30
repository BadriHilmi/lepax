import { createHash } from "node:crypto";

const maxBytes = 5 * 1024 * 1024;
const maxEncoded = 4 * Math.ceil(maxBytes / 3);

export function avatarHandler({ verify, save, upload, now = Date.now }) {
  // Per-instance backstop. Configure a shared rate limit on the HTTPS gateway.
  const recent = new Map();
  return async (req, res) => {
    const end = (status) => {
      res.writeHead(status);
      res.end();
    };
    if (req.method !== "POST" || req.url !== "/avatar") return end(404);
    const token = /^Bearer ([^ ]+)$/.exec(req.headers.authorization || "")?.[1];
    if (!token) return end(401);
    let uid;
    try {
      ({ uid } = await verify(token));
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return end(403);
    } catch {
      return end(401);
    }
    if (req.headers["content-type"]?.split(";")[0] !== "text/plain")
      return end(415);
    if (+req.headers["content-length"] > maxEncoded) return end(413);
    const time = now();
    for (const [id, until] of recent) if (until <= time) recent.delete(id);
    if (recent.has(uid) || recent.size >= 5000) return end(429);
    recent.set(uid, time + 15000);
    try {
      let body = "";
      for await (const chunk of req) {
        if (chunk.length + body.length > maxEncoded) return end(413);
        body += chunk.toString("latin1");
      }
      const image = Buffer.from(body, "base64");
      if (
        image.length > maxBytes ||
        image.toString("base64") !== body ||
        image[0] !== 0xff ||
        image[1] !== 0xd8 ||
        image[2] !== 0xff
      )
        return end(415);
      await save(uid, await upload(uid, image));
      end(204);
    } catch {
      end(502);
    }
  };
}

export function cloudinaryUpload({ cloud, apiKey, secret }, send = fetch) {
  if (!cloud || !/^[a-zA-Z0-9_-]+$/.test(cloud) || !apiKey || !secret)
    throw new Error("Cloudinary server settings required");
  return async (uid, image) => {
    const params = {
      allowed_formats: "jpg",
      overwrite: "true",
      public_id: "avatars/" + uid,
      timestamp: String(Math.floor(Date.now() / 1000)),
      transformation: "c_fill,h_200,w_200",
    };
    const canonical = Object.keys(params)
      .sort()
      .map((k) => k + "=" + params[k])
      .join("&");
    const signature = createHash("sha256")
      .update(canonical + secret)
      .digest("hex");
    const body = new FormData();
    for (const [k, v] of Object.entries({
      ...params,
      api_key: apiKey,
      signature,
    }))
      body.append(k, v);
    body.append(
      "file",
      new Blob([image], { type: "image/jpeg" }),
      "avatar.jpg",
    );
    const result = await send(
      "https://api.cloudinary.com/v1_1/" + cloud + "/image/upload",
      {
        method: "POST",
        body,
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!result.ok) throw new Error("Upload failed");
    const data = await result.json();
    if (
      data.public_id !== params.public_id ||
      !Number.isSafeInteger(data.version) ||
      data.format !== "jpg"
    )
      throw new Error("Unexpected upload response");
    return (
      "https://res.cloudinary.com/" +
      cloud +
      "/image/upload/v" +
      data.version +
      "/" +
      params.public_id +
      ".jpg"
    );
  };
}
