import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { httpError } from "../utils/httpError.js";

const uploads = fileURLToPath(new URL("../../uploads/hotels/", import.meta.url));
const MAX_BYTES = 5 * 1024 * 1024;
const bad = (message, status = 400) => { throw httpError(status, message); };
const validId = (id) => /^[a-f0-9]{24}$/i.test(String(id));
const ownPath = (url, hotelId) => validId(hotelId) && new RegExp(`^/uploads/hotels/${hotelId}/[a-f0-9-]{36}\\.(jpg|png|webp)$`, "i").test(url);
export async function normalizeOwnerImages(urls, previous = [], hotelId) {
  if (!Array.isArray(urls) || urls.length > 20) bad("Tối đa 20 ảnh cho mỗi hồ sơ.");
  const old = new Map(previous.map(x => [x.url, x]));
  const seen = new Set();
  const result = urls.map((value, i) => {
    if (typeof value !== "string") bad("URL ảnh không hợp lệ.");
    const url = value.trim();
    if (!url || url.length > 2048 || seen.has(url)) bad("Ảnh trống, quá dài hoặc bị trùng.");
    seen.add(url);
    if (!ownPath(url, hotelId) && !(old.has(url) && url.startsWith("/uploads/"))) {
      try {
        const parsed = new URL(url);
        if (!/^https?:\/\/\S+$/i.test(url) || !/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) throw Error();
      } catch { bad("Chỉ chấp nhận URL HTTP/HTTPS hoặc ảnh đã tải lên của khách sạn."); }
    }
    const item = old.get(url);
    return { ...(item?._id ? { _id: item._id } : {}), url, publicId: item?.publicId || "", isPrimary: i === 0 };
  });
  for (const item of result) {
    if (ownPath(item.url, hotelId) && !old.has(item.url)) {
      const file = await stat(path.join(uploads, String(hotelId), path.basename(item.url))).catch(() => null);
      if (!file?.isFile()) bad("Ảnh tải lên không tồn tại.");
    }
  }
  return result;
}
export function decodeOwnerPhoto(value) {
  if (typeof value !== "string" || value.length > Math.ceil(MAX_BYTES / 3) * 4 + 64) bad("Ảnh tối đa 5 MB.", 413);
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) bad("Chỉ hỗ trợ ảnh JPG, PNG, WebP.");
  const data = Buffer.from(match[2], "base64");
  if (!data.length || data.length > MAX_BYTES) bad("Ảnh tối đa 5 MB.", 413);
  const kind = match[1];
  const valid = kind === "jpeg" ? data.length >= 4 && data[0] === 255 && data[1] === 216 && data[2] === 255 && data.at(-2) === 255 && data.at(-1) === 217 : kind === "png" ? data.length >= 24 && data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && data.toString("ascii",12,16)==="IHDR" : data.length >= 20 && data.toString("ascii",0,4)==="RIFF" && data.toString("ascii",8,12)==="WEBP" && data.readUInt32LE(4)+8===data.length;
  if (!valid) bad("Nội dung file không khớp định dạng ảnh.");
  return { data, ext: kind === "jpeg" ? "jpg" : kind };
}
export async function uploadOwnerPhoto(hotelId, value) {
  if (!validId(hotelId)) bad("Khách sạn không hợp lệ.");
  const {data, ext} = decodeOwnerPhoto(value);
  const dir = path.join(uploads, String(hotelId));
  await mkdir(dir, {recursive:true});
  // Protect local disk from unbounded uploads. No automatic deletion of shared files.
  if ((await readdir(dir)).length >= 300) bad("Kho ảnh khách sạn đã đạt giới hạn 300 file. Liên hệ quản trị viên để dọn ảnh không sử dụng.", 409);
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(dir,name), data, {flag:"wx"});
  return {url:`/uploads/hotels/${hotelId}/${name}`};
}
