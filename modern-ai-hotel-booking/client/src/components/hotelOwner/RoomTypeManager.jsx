import { getImageUrl } from "../../utils/imageUrl";
import { useState } from "react";
import {
  BedDouble,
  Users,
  Ruler,
  Image,
  Search,
  LayoutGrid,
  List,
  Plus,
  CalendarDays,
  DoorOpen,
  Pencil,
  Trash2,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
const money = (n) => Number(n || 0).toLocaleString("vi-VN") + " đ";
const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
const soft = "sy-owner-soft rounded-lg border px-3 py-2 text-sm";
const primary =
  "sy-owner-primary rounded-xl px-4 py-2.5 text-sm font-semibold text-white";
export default function RoomTypeManager({
  types,
  rooms,
  inventory,
  busy,
  onCreate,
  onEdit,
  onToggle,
  onDelete,
  onNavigate,
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("name");
  const [layout, setLayout] = useState("grid");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(6);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const counts = (t) => {
    const list = rooms.filter((r) => String(r.roomTypeId) === String(t._id));
    return {
      total: list.length,
      ready: list.filter(
        (r) => r.status === "AVAILABLE" && !r.occupiedBookingCode,
      ).length,
      occupied: list.filter((r) => Boolean(r.occupiedBookingCode)).length,
      maintenance: list.filter((r) => r.status === "MAINTENANCE").length,
      paused: list.filter((r) => r.pausedByType).length,
      inactive: list.filter((r) => r.status === "INACTIVE" && !r.pausedByType)
        .length,
    };
  };
  const todayRow = (t) =>
    inventory.find(
      (r) =>
        String(r.roomTypeId) === String(t._id) &&
        new Date(r.date).toDateString() === today.toDateString(),
    );
  const available = (t) =>
    t.status !== "ACTIVE" ? 0 : todayRow(t)?.availableRooms;
  const label = (t) =>
    t.status === "ACTIVE"
      ? "Đang bán"
      : t.salesPaused
        ? "Đã ngừng bán"
        : "Chưa / ngừng bán";
  const filtered = types
    .filter(
      (t) =>
        (!filter || t.status === filter) &&
        norm(`${t.name} ${t.bedType} ${t.description}`).includes(norm(query)),
    )
    .sort((a, b) =>
      sort === "priceAsc"
        ? a.basePrice - b.basePrice
        : sort === "priceDesc"
          ? b.basePrice - a.basePrice
          : sort === "capacity"
            ? (b.capacity?.total || 0) - (a.capacity?.total || 0)
            : a.name.localeCompare(b.name, "vi"),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * size, current * size);
  const reset = () => {
    setQuery("");
    setFilter("");
    setSort("name");
    setPage(1);
  };
  const actions = (t) => (
    <div className="sy-rt-actions">
      <button className={soft} disabled={busy} onClick={() => onEdit(t)}>
        <Pencil size={15} /> Sửa
      </button>
      <button className={soft} disabled={busy} onClick={() => onToggle(t)}>
        {t.status === "ACTIVE" ? (
          <PauseCircle size={15} />
        ) : (
          <PlayCircle size={15} />
        )}{" "}
        {t.status === "ACTIVE" ? "Ngừng bán" : "Mở bán"}
      </button>
      <button
        className={soft}
        disabled={busy}
        onClick={() => onDelete(t)}
        aria-label={`Xóa ${t.name}`}
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
  return (
    <div className="sy-rt space-y-4">
      <div className="sy-rt-stats">
        {[
          ["Tất cả loại phòng", types.length, ""],
          [
            "Đang bán",
            types.filter((t) => t.status === "ACTIVE").length,
            "ACTIVE",
          ],
          [
            "Chưa / ngừng bán",
            types.filter((t) => t.status !== "ACTIVE").length,
            "INACTIVE",
          ],
          ["Phòng vật lý", rooms.length, null],
        ].map(([name, value, key]) => (
          <button
            key={name}
            type="button"
            className="sy-rt-stat"
            disabled={key === null}
            aria-pressed={key !== null && filter === key}
            onClick={() => {
              if (key !== null) {
                setFilter(key);
                setPage(1);
              }
            }}
          >
            <BedDouble size={20} />
            <span>{name}</span>
            <strong>{value}</strong>
          </button>
        ))}
      </div>
      <section className="sy-owner-panel rounded-2xl border bg-white p-5">
        <div className="sy-rt-heading">
          <div>
            <h2>Danh mục loại phòng</h2>
            <p>Quản lý cấu hình, giá cơ bản và trạng thái mở bán.</p>
          </div>
          <button className={primary} disabled={busy} onClick={onCreate}>
            <Plus size={17} /> Thêm loại phòng
          </button>
        </div>
        <div className="sy-rt-filters">
          <label className="sy-rt-search">
            <Search size={17} />
            <input
              aria-label="Tìm loại phòng"
              placeholder="Tìm tên, loại giường..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Trạng thái"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang bán</option>
            <option value="INACTIVE">Chưa / ngừng bán</option>
          </select>
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="name">Tên A–Z</option>
            <option value="priceAsc">Giá thấp đến cao</option>
            <option value="priceDesc">Giá cao đến thấp</option>
            <option value="capacity">Sức chứa giảm dần</option>
          </select>
          <div className="sy-rt-actions">
            <button
              aria-label="Dạng thẻ"
              aria-pressed={layout === "grid"}
              className={soft}
              onClick={() => setLayout("grid")}
            >
              <LayoutGrid size={18} />
            </button>
            <button
              aria-label="Dạng bảng"
              aria-pressed={layout === "table"}
              className={soft}
              onClick={() => setLayout("table")}
            >
              <List size={18} />
            </button>
          </div>
        </div>
        <div className="sy-rt-heading sy-rt-result">
          <span>{filtered.length} loại phòng phù hợp</span>
          <button className={soft} onClick={reset}>
            Đặt lại bộ lọc
          </button>
        </div>
        {!visible.length ? (
          <div className="sy-rt-empty">
            <BedDouble size={36} />
            <strong>Không có loại phòng phù hợp</strong>
            <span>Thử đổi bộ lọc hoặc thêm loại phòng mới.</span>
          </div>
        ) : layout === "grid" ? (
          <div className="sy-rt-grid">
            {visible.map((t) => {
              const c = counts(t),
                a = available(t);
              return (
                <article className="sy-rt-card" key={t._id}>
                  <div className="sy-rt-cover">
                    <Image size={32} />
                    {t.images?.[0]?.url && (
                      <img
                        src={getImageUrl(t.images[0].url)}
                        alt={t.name}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                    <span data-active={t.status === "ACTIVE"}>{label(t)}</span>
                  </div>
                  <div className="sy-rt-body">
                    <h3>{t.name}</h3>
                    <div className="sy-rt-meta">
                      <span>
                        <Users size={15} /> {t.capacity?.adults ?? 0} người lớn
                        · {t.capacity?.children ?? 0} trẻ em
                      </span>
                      <span>
                        <Ruler size={15} /> {t.size ?? 0} m²
                      </span>
                      <span>
                        <BedDouble size={15} /> {t.bedType || "—"}
                      </span>
                    </div>
                    <div className="sy-rt-price">
                      <small>Giá cơ bản / đêm</small>
                      <strong>{money(t.basePrice)}</strong>
                    </div>
                    <div className="sy-rt-counts">
                      <div>
                        <strong>{c.total}</strong>
                        <small>Phòng vật lý</small>
                      </div>
                      <div>
                        <strong>{c.ready}</strong>
                        <small>Sẵn sàng</small>
                      </div>
                      <div>
                        <strong>{a ?? "—"}</strong>
                        <small>Có thể đặt hôm nay</small>
                      </div>
                    </div>
                    <p className="sy-rt-note">
                      Đang lưu trú {c.occupied} · Bảo trì {c.maintenance} ·
                      Ngừng theo loại {c.paused} · Ngừng riêng {c.inactive}
                    </p>
                    {actions(t)}
                    <div className="sy-rt-actions sy-rt-links">
                      <button
                        className={soft}
                        onClick={() => onNavigate("rooms", t._id)}
                      >
                        <DoorOpen size={15} /> Phòng vật lý
                      </button>
                      <button
                        className={soft}
                        onClick={() => onNavigate("inventory", t._id)}
                      >
                        <CalendarDays size={15} /> Giá & tồn phòng
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="sy-owner-table w-full text-sm">
              <thead>
                <tr>
                  {[
                    "Tên loại phòng",
                    "Sức chứa",
                    "Giá cơ bản",
                    "Phòng vật lý",
                    "Có thể đặt hôm nay",
                    "Trạng thái",
                    "Thao tác",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => (
                  <tr key={t._id}>
                    <td>{t.name}</td>
                    <td>{t.capacity?.total ?? "—"}</td>
                    <td>{money(t.basePrice)}</td>
                    <td>{counts(t).total}</td>
                    <td>{available(t) ?? "—"}</td>
                    <td>{label(t)}</td>
                    <td>{actions(t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="sy-rt-heading sy-rt-result">
          <label>
            Hiển thị{" "}
            <select
              value={size}
              onChange={(e) => {
                setSize(+e.target.value);
                setPage(1);
              }}
            >
              {[6, 12, 24].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className="sy-rt-actions">
            <button
              className={soft}
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
            >
              Trước
            </button>
            <span>
              Trang {current}/{pages}
            </span>
            <button
              className={soft}
              disabled={current >= pages}
              onClick={() => setPage(current + 1)}
            >
              Sau
            </button>
          </div>
        </div>
        <p className="sy-rt-note">
          Giá cơ bản dùng khi tạo tồn phòng mới; giá đã thiết lập theo ngày và
          giá booking cũ không tự thay đổi. Dấu — nghĩa là chưa có dữ liệu tồn
          hôm nay.
        </p>
      </section>
    </div>
  );
}
