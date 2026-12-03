import { useState, useMemo, useEffect } from "react";
import {
  DoorOpen,
  BedDouble,
  Search,
  LayoutDashboard,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
} from "lucide-react";
const statusNames = {
  AVAILABLE: "Sẵn sàng",
  MAINTENANCE: "Bảo trì",
  INACTIVE: "Ngừng hoạt động",
};
const statuses = Object.keys(statusNames);
const norm = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
const compare = (a, b) =>
  String(a).localeCompare(String(b), "vi", { numeric: true });
const btn = "sy-owner-soft sy-pr-button";
export default function PhysicalRoomManager({
  rooms,
  types,
  roomFilter,
  setRoomFilter,
  busy,
  onCreate,
  onBulkCreate,
  onEdit,
  onDelete,
  onStatus,
  onNavigate,
  onBooking,
}) {
  const [query, setQuery] = useState("");
  const [floor, setFloor] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState("floor");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(24);
  const [selected, setSelected] = useState([]);
  const [nextStatus, setNextStatus] = useState("MAINTENANCE");
  const typeMap = useMemo(
    () => new Map(types.map((t) => [String(t._id), t])),
    [types],
  );
  const isLocked = (r) =>
    Boolean(
      r.occupiedBookingCode ||
      r.pausedByType ||
      typeMap.get(String(r.roomTypeId))?.salesPaused,
    );
  const floors = [...new Set(rooms.map((r) => r.floor ?? 0))].sort(
    (a, b) => a - b,
  );
  const filtered = rooms
    .filter(
      (r) =>
        (!roomFilter || String(r.roomTypeId) === roomFilter) &&
        (floor === "" || String(r.floor ?? 0) === floor) &&
        (!status ||
          (status === "OCCUPIED"
            ? !!r.occupiedBookingCode
            : r.status === status && !r.occupiedBookingCode)) &&
        norm(
          `${r.roomNumber} ${r.occupiedBookingCode || ""} ${typeMap.get(String(r.roomTypeId))?.name || ""}`,
        ).includes(norm(query.trim())),
    )
    .sort(
      (a, b) =>
        (a.floor ?? 0) - (b.floor ?? 0) || compare(a.roomNumber, b.roomNumber),
    );
  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pageCount);
  const visible = filtered.slice((current - 1) * size, current * size);
  const groups = [...new Set(visible.map((r) => r.floor ?? 0))].map((f) => [
    f,
    visible.filter((r) => (r.floor ?? 0) === f),
  ]);
  const validSelected = selected.filter((id) =>
    rooms.some((r) => String(r._id) === id && !isLocked(r)),
  );
  const selectable = visible
    .filter((r) => !isLocked(r))
    .map((r) => String(r._id));
  const allChecked =
    selectable.length > 0 &&
    selectable.every((id) => validSelected.includes(id));
  useEffect(() => {
    setPage(1);
    setSelected([]);
  }, [query, floor, status, roomFilter, size, view]);
  useEffect(() => {
    setSelected([]);
  }, [rooms]);
  const toggle = (id) =>
    setSelected((old) =>
      old.includes(id)
        ? old.filter((x) => x !== id)
        : [...old, id].slice(0, 50),
    );
  const reset = () => {
    setQuery("");
    setFloor("");
    setStatus("");
    setRoomFilter("");
    setPage(1);
    setSelected([]);
  };
  const badge = (r) =>
    r.occupiedBookingCode ? (
      <span
        className="sy-pr-badge sy-bo-occupied"
        title={r.occupiedBookingCode}
      >
        Đang lưu trú · {r.occupiedBookingCode}
      </span>
    ) : (
      <span className={`sy-pr-badge sy-pr-${r.status.toLowerCase()}`}>
        {statusNames[r.status] || r.status}
      </span>
    );
  const selectRoom = (r) => (
    <input
      type="checkbox"
      aria-label={`Chọn phòng ${r.roomNumber}`}
      checked={validSelected.includes(String(r._id))}
      disabled={busy || isLocked(r)}
      onChange={() => toggle(String(r._id))}
    />
  );
  const actions = (r) => (
    <div className="sy-pr-actions">
      <button
        type="button"
        className={btn}
        disabled={busy || isLocked(r)}
        onClick={() => onEdit(r)}
      >
        Sửa
      </button>
      <select
        className="sy-owner-input sy-pr-status-select"
        aria-label={`Đổi trạng thái phòng ${r.roomNumber}`}
        value={r.status}
        disabled={busy || isLocked(r)}
        onChange={(e) => onStatus([r._id], e.target.value)}
      >
        {statuses.map((s) => (
          <option value={s} key={s}>
            {statusNames[s]}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={btn + " sy-pr-delete"}
        disabled={busy || isLocked(r)}
        onClick={() => onDelete(r)}
      >
        Xóa
      </button>
    </div>
  );
  const inventoryLink = (r) => (
    <>
      {r.occupiedBookingCode && (
        <button
          type="button"
          className="sy-pr-link"
          onClick={() => onBooking?.(r.occupiedBookingCode)}
        >
          Xem đơn {r.occupiedBookingCode} →
        </button>
      )}
      <button
        type="button"
        className="sy-pr-link"
        disabled={busy || !typeMap.has(String(r.roomTypeId))}
        onClick={() => onNavigate("inventory", String(r.roomTypeId))}
      >
        <CalendarDays size={15} /> Giá & tồn phòng
      </button>
    </>
  );
  return (
    <div className="sy-pr-root">
      <div className="sy-pr-stats">
        {[
          ["Tổng phòng", rooms.length, "", DoorOpen],
          ...[...statuses].map((s) => [
            statusNames[s],
            rooms.filter((r) => r.status === s && !r.occupiedBookingCode)
              .length,
            s,
            s === "AVAILABLE"
              ? CheckCircle2
              : s === "MAINTENANCE"
                ? AlertCircle
                : BedDouble,
          ]),
          [
            "Đang lưu trú",
            rooms.filter((r) => r.occupiedBookingCode).length,
            "OCCUPIED",
            DoorOpen,
          ],
        ].map(([label, count, s, Icon]) => (
          <button
            type="button"
            key={label}
            className={`sy-pr-stat ${status === s ? "is-active" : ""}`}
            onClick={() => setStatus(s)}
            aria-pressed={status === s}
          >
            <span>{label}</span>
            <Icon size={20} />
            <strong>{count}</strong>
          </button>
        ))}
      </div>
      <section className="sy-owner-panel sy-pr-panel">
        <div className="sy-pr-header">
          <div>
            <h2>Sơ đồ & danh sách phòng</h2>
            <p>Quản lý nguồn cung vật lý của khách sạn theo từng tầng.</p>
          </div>
          <div className="sy-pr-actions">
            <button
              type="button"
              className={btn}
              disabled={busy || !types.some((t) => !t.salesPaused)}
              onClick={onBulkCreate}
            >
              + Thêm hàng loạt
            </button>
            <button
              type="button"
              className="sy-owner-primary sy-pr-button"
              disabled={busy || !types.some((t) => !t.salesPaused)}
              onClick={onCreate}
            >
              + Thêm phòng
            </button>
          </div>
        </div>
        <div className="sy-pr-filters">
          <label className="sy-pr-search">
            <Search size={17} />
            <input
              aria-label="Tìm phòng"
              placeholder="Tìm số phòng, loại phòng…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            className="sy-owner-input"
            aria-label="Lọc loại phòng"
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
          >
            <option value="">Tất cả loại phòng</option>
            {types.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            className="sy-owner-input"
            aria-label="Lọc tầng"
            value={floor}
            onChange={(e) => setFloor(e.target.value)}
          >
            <option value="">Tất cả tầng</option>
            {floors.map((f) => (
              <option key={f} value={f}>
                Tầng {f}
              </option>
            ))}
          </select>
          <select
            className="sy-owner-input"
            aria-label="Lọc trạng thái"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="OCCUPIED">Đang lưu trú</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {statusNames[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="sy-pr-toolbar">
          <span>
            {filtered.length} / {rooms.length} phòng ·{" "}
            <button className="sy-pr-link" type="button" onClick={reset}>
              Đặt lại bộ lọc
            </button>
          </span>
          <div className="sy-pr-actions">
            <button
              type="button"
              className={`${btn} ${view === "floor" ? "is-active" : ""}`}
              aria-pressed={view === "floor"}
              onClick={() => setView("floor")}
            >
              <LayoutDashboard size={16} /> Sơ đồ tầng
            </button>
            <button
              type="button"
              className={`${btn} ${view === "table" ? "is-active" : ""}`}
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              Danh sách
            </button>
          </div>
        </div>
        <p className="sy-pr-note">
          Sẵn sàng là trạng thái vận hành vật lý, không đồng nghĩa còn trống để
          đặt theo ngày. Phòng ngừng theo loại chỉ được sửa sau khi mở bán lại.
          Phòng đã gán cho khách đang lưu trú được khóa chỉnh sửa; các booking
          cũ chưa gán phòng không thể hiện ở từng thẻ.
        </p>
        {filtered.length > 0 && (
          <div className="sy-pr-selection">
            <label>
              <input
                type="checkbox"
                checked={allChecked}
                disabled={busy || !selectable.length}
                onChange={() =>
                  setSelected((old) =>
                    allChecked
                      ? old.filter((id) => !selectable.includes(id))
                      : [...new Set([...old, ...selectable])].slice(0, 50),
                  )
                }
              />{" "}
              Chọn phòng trên trang
            </label>
            <span>Đã chọn {validSelected.length}/50</span>
            <select
              className="sy-owner-input"
              aria-label="Trạng thái hàng loạt"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {statusNames[s]}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="sy-owner-primary sy-pr-button"
              disabled={busy || !validSelected.length}
              onClick={() => onStatus(validSelected, nextStatus)}
            >
              Áp dụng trạng thái
            </button>
            <button
              type="button"
              className="sy-pr-link"
              onClick={() => setSelected([])}
            >
              Bỏ chọn
            </button>
          </div>
        )}
        {!filtered.length ? (
          <div className="sy-pr-empty">
            <DoorOpen size={34} />
            <strong>Không có phòng phù hợp</strong>
            <p>Thay đổi bộ lọc hoặc thêm phòng vật lý mới.</p>
            <button className={btn} type="button" onClick={reset}>
              Đặt lại bộ lọc
            </button>
          </div>
        ) : view === "floor" ? (
          groups.map(([f, list]) => (
            <div className="sy-pr-floor" key={f}>
              <h3>
                Tầng {f} <span>{list.length} phòng trên trang</span>
              </h3>
              <div className="sy-pr-grid">
                {list.map((r) => (
                  <article
                    key={r._id}
                    className={`sy-pr-card sy-pr-${r.status.toLowerCase()} ${validSelected.includes(String(r._id)) ? "is-selected" : ""}`}
                  >
                    <div className="sy-pr-card-head">
                      <DoorOpen size={24} />
                      {selectRoom(r)}
                    </div>
                    <strong className="sy-pr-number">{r.roomNumber}</strong>
                    <p
                      className="sy-pr-type"
                      title={typeMap.get(String(r.roomTypeId))?.name}
                    >
                      {typeMap.get(String(r.roomTypeId))?.name || "—"}
                    </p>
                    {badge(r)}
                    {isLocked(r) && (
                      <small>
                        {r.occupiedBookingCode
                          ? "Khóa do đang lưu trú"
                          : "Khóa chỉnh sửa theo loại phòng"}
                      </small>
                    )}
                    {actions(r)}
                    {inventoryLink(r)}
                  </article>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="sy-pr-table-wrap">
            <table className="sy-pr-table">
              <thead>
                <tr>
                  <th>Chọn</th>
                  <th>Số phòng</th>
                  <th>Loại phòng</th>
                  <th>Tầng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r._id}>
                    <td>{selectRoom(r)}</td>
                    <td>
                      <strong>{r.roomNumber}</strong>
                    </td>
                    <td>
                      {typeMap.get(String(r.roomTypeId))?.name || "—"}
                      {inventoryLink(r)}
                    </td>
                    <td>{r.floor ?? 0}</td>
                    <td>
                      {badge(r)}
                      {isLocked(r) && (
                        <small className="block">
                          {r.occupiedBookingCode
                            ? "Khóa do đang lưu trú"
                            : "Khóa theo loại"}
                        </small>
                      )}
                    </td>
                    <td>{actions(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="sy-pr-toolbar sy-pr-footer">
          <span>
            {filtered.length ? (current - 1) * size + 1 : 0}–
            {Math.min(current * size, filtered.length)} / {filtered.length}{" "}
            phòng
          </span>
          <div className="sy-pr-actions">
            <select
              className="sy-owner-input"
              value={size}
              aria-label="Số phòng mỗi trang"
              onChange={(e) => setSize(Number(e.target.value))}
            >
              {[12, 24, 48].map((n) => (
                <option key={n} value={n}>
                  {n} / trang
                </option>
              ))}
            </select>
            <button
              className={btn}
              type="button"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              Trước
            </button>
            <span>
              {current}/{pageCount}
            </span>
            <button
              className={btn}
              type="button"
              disabled={current === pageCount}
              onClick={() => setPage(current + 1)}
            >
              Sau
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
