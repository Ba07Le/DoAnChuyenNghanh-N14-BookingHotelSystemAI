import { useState } from "react";
import { Plus, Pencil, Trash2, LockKeyhole, Loader2 } from "lucide-react";
import { ownerRequest } from "../../api/ownerApi";
export const amenityCategories = {
  BASIC: "Cơ bản",
  ROOM: "Trong phòng",
  HOTEL: "Khách sạn",
  FOOD: "Ẩm thực",
  WELLNESS: "Thư giãn & sức khỏe",
  OTHER: "Khác",
};
const soft = "sy-owner-soft rounded-lg px-3 py-2 text-sm",
  primary = "sy-owner-primary rounded-xl px-4 py-2.5 text-sm font-semibold",
  input = "sy-owner-input w-full rounded-xl border px-3 py-2.5 text-sm";
export default function CatalogEditor({
  kind,
  category,
  amenities = [],
  groups = [],
  beds = [],
  Dialog,
  onClose,
  onRefresh,
}) {
  const isBed = kind === "bed";
  const [form, setForm] = useState(null),
    [pendingDelete, setPendingDelete] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const entries = isBed
    ? beds
    : amenities.filter((a) => a.category === category);
  const shared = groups
      .filter(
        (g) => g.category === category && g.entries.some((a) => !a.ownerId),
      )
      .map((g) => ({ ...g.entries.find((a) => !a.ownerId), name: g.name })),
    own = entries.filter((a) => a.ownerId);
  const start = (row) => {
    setError("");
    setNotice("");
    setPendingDelete(null);
    setForm({
      id: row ? (isBed ? row.key : row._id) : null,
      name: row?.name || row?.label || "",
      category: row?.category || category,
    });
  };
  async function submit(method, path, data) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await ownerRequest(method, path, data);
      await onRefresh();
      setForm(null);
      setPendingDelete(null);
      setNotice("Đã cập nhật danh mục.");
    } catch (e) {
      setError(
        e.response?.data?.message ||
          e.message ||
          "Không thể cập nhật danh mục.",
      );
    } finally {
      setBusy(false);
    }
  }
  const base = isBed ? "/bed-types" : "/amenities";
  const save = (e) => {
    e.preventDefault();
    submit(
      form.id ? "patch" : "post",
      form.id ? `${base}/${encodeURIComponent(form.id)}` : base,
      { name: form.name, ...(!isBed ? { category: form.category } : {}) },
    );
  };
  const renderRow = (row, locked = false) => (
    <div className="sy-ce-row" key={isBed ? row.key : row._id}>
      <div>
        <strong>{row.name || row.label}</strong>
        <small>
          {isBed
            ? `${row.used} loại phòng đang sử dụng`
            : locked
              ? "Danh mục dùng chung"
              : "Tiện nghi riêng của bạn"}
        </small>
      </div>
      {locked ? (
        <LockKeyhole size={17} aria-label="Danh mục dùng chung" />
      ) : (
        <div className="sy-ce-actions">
          <button
            className={soft}
            type="button"
            disabled={busy}
            aria-label={`Sửa ${row.name || row.label}`}
            onClick={() => start(row)}
          >
            <Pencil size={15} /> Sửa
          </button>
          <button
            className={soft}
            type="button"
            disabled={busy || Boolean(isBed && row.used)}
            aria-label={`Xóa ${row.name || row.label}`}
            title={
              isBed && row.used
                ? "Đang sử dụng, không thể xóa"
                : "Xóa khỏi danh mục"
            }
            onClick={() => {
              setError("");
              setForm(null);
              setPendingDelete(row);
            }}
          >
            <Trash2 size={15} /> Xóa
          </button>
        </div>
      )}
    </div>
  );
  return (
    <Dialog
      title={
        isBed
          ? "Quản lý danh mục loại giường"
          : `Quản lý tiện nghi · ${amenityCategories[category]}`
      }
      wide
      busy={busy}
      onClose={onClose}
      error={error}
    >
      <div className="sy-ce space-y-3">
        <p className="sy-mm-info">
          {isBed
            ? "Danh mục dùng cho toàn bộ khách sạn của tài khoản Owner. Đổi tên sẽ cập nhật các loại phòng của bạn đang dùng tên cũ. Loại giường chỉ hiện trong bộ lọc Customer khi có loại phòng đang bán tại khách sạn đã duyệt."
            : "Tiện nghi dùng chung được bảo vệ, không cho Owner sửa hoặc xóa toàn hệ thống. Bạn có thể bỏ chọn chúng khỏi hồ sơ, hoặc tạo, sửa, xóa tiện nghi riêng. Thay đổi danh mục được lưu ngay, khác với nút lưu tiện nghi và ảnh của hồ sơ."}
        </p>
        <div className="sy-ce-heading">
          <strong>
            {isBed
              ? `${entries.length} loại giường`
              : `${own.length} tiện nghi riêng`}
          </strong>
          <button
            type="button"
            className={primary}
            disabled={busy}
            onClick={() => start(null)}
          >
            <Plus size={16} /> {isBed ? "Thêm loại giường" : "Thêm tiện nghi"}
          </button>
        </div>
        {notice && (
          <p role="status" className="sy-mm-info">
            {notice}
          </p>
        )}
        {form && (
          <form onSubmit={save} className="sy-ce-form">
            <label>
              Tên {isBed ? "loại giường" : "tiện nghi"}
              <input
                autoFocus
                className={input}
                value={form.name}
                maxLength={100}
                required
                disabled={busy}
                onChange={(e) =>
                  setForm((old) => ({ ...old, name: e.target.value }))
                }
              />
            </label>
            {!isBed && (
              <label>
                Nhóm tiện nghi
                <select
                  className={input}
                  value={form.category}
                  disabled={busy}
                  onChange={(e) =>
                    setForm((old) => ({ ...old, category: e.target.value }))
                  }
                >
                  {Object.entries(amenityCategories).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {isBed && form.id && (
              <p className="text-sm text-slate-600">
                Tên mới sẽ thay thế tên cũ trên các loại phòng thuộc tài khoản
                của bạn. Giá và booking không thay đổi.
              </p>
            )}
            <div className="sy-ce-actions">
              <button
                type="button"
                className={soft}
                disabled={busy}
                onClick={() => setForm(null)}
              >
                Hủy
              </button>
              <button className={primary} disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : null}{" "}
                Lưu danh mục
              </button>
            </div>
          </form>
        )}
        {pendingDelete && (
          <div className="sy-ce-form">
            <strong>
              Xóa {pendingDelete.name || pendingDelete.label} khỏi danh mục?
            </strong>
            <p className="text-sm text-slate-600">
              Chỉ xóa được khi không còn hồ sơ hoặc loại phòng sử dụng.
            </p>
            <div className="sy-ce-actions">
              <button
                type="button"
                className={soft}
                disabled={busy}
                onClick={() => setPendingDelete(null)}
              >
                Quay lại
              </button>
              <button
                className={primary}
                type="button"
                disabled={busy}
                onClick={() =>
                  submit(
                    "delete",
                    `${base}/${encodeURIComponent(isBed ? pendingDelete.key : pendingDelete._id)}`,
                  )
                }
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        )}
        <div className="sy-ce-list">
          {(isBed ? entries : own).map((a) => renderRow(a))}
          {!(isBed ? entries : own).length && (
            <p className="text-sm text-slate-500">
              Chưa có mục riêng. Nhấn Thêm để bắt đầu.
            </p>
          )}
        </div>
        {!isBed && shared.length > 0 && (
          <>
            <h3 className="font-semibold">Danh mục dùng chung</h3>
            <div className="sy-ce-list">
              {shared.map((a) => renderRow(a, true))}
            </div>
          </>
        )}
        <div className="sy-ce-actions">
          <button
            type="button"
            className={soft}
            disabled={busy}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>
    </Dialog>
  );
}
