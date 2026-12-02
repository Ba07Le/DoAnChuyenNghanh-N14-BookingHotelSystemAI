import { useState, useEffect } from "react";
import { RefreshCw, Search, Eye, History, Clock, Layers, ShieldCheck } from "lucide-react";
import { useAuditLogs } from "../../hooks/useAdmin";
import { QueryBoundary, Pagination, Modal, fmtDateTime, useDebounce } from "../../components/admin/ui";
const ENTITIES = { User: "Người dùng", Hotel: "Khách sạn", Booking: "Đặt phòng", Coupon: "Mã giảm giá", Destination: "Điểm đến", System: "Hệ thống" };
const ACTIONS = {
  USER_BLOCKED: "Khoá tài khoản", USER_ACTIVATED: "Mở khoá tài khoản", USER_DEACTIVATED: "Ngưng tài khoản", USER_ROLE_CHANGED: "Đổi vai trò",
  HOTEL_APPROVED: "Duyệt khách sạn", HOTEL_REJECTED: "Từ chối khách sạn", HOTEL_SUSPENDED: "Tạm ngưng khách sạn", HOTEL_RESTORED: "Mở lại khách sạn",
  DESTINATION_CREATED: "Thêm điểm đến", DESTINATION_UPDATED: "Cập nhật điểm đến", DESTINATION_DELETED: "Xóa điểm đến", DESTINATION_ACTIVATED: "Hiện điểm đến", DESTINATION_HIDDEN: "Ẩn điểm đến",
  BOOKING_CANCELLED_BY_ADMIN: "Huỷ đặt phòng",
  COUPON_CREATED: "Tạo mã giảm giá", COUPON_UPDATED: "Sửa mã giảm giá", COUPON_ACTIVATED: "Bật mã giảm giá", COUPON_DEACTIVATED: "Tắt mã giảm giá", COUPON_DELETED: "Xoá mã giảm giá",
};
const META_KEYS = { name: "Tên", email: "Email", reason: "Lý do", before: "Trước", after: "Sau", bookingCode: "Mã đặt phòng", refunded: "Hoàn tiền", upcomingBookings: "Đơn sắp tới", code: "Mã", fields: "Trường đã sửa", discountType: "Loại giảm", discountValue: "Giá trị" };
const fmtMeta = (v) => (typeof v === "boolean" ? (v ? "Có" : "Không") : typeof v === "object" ? JSON.stringify(v, null, 2) : String(v));

const EMPTY = { entity: "", action: "", from: "", to: "", sort: "newest", page: 1, limit: 15 };
const day = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const entries = l => Object.entries(l.metadata || {}).filter(([,v]) => v !== "" && v != null);
const entityLabel = v => ENTITIES[v] || v || "—";
const actionLabel = v => ACTIONS[v] || v || "—";
const target = l => l.metadata?.bookingCode || l.metadata?.code || l.metadata?.name || l.metadata?.email || l.entityId || "—";
const ipLabel = ip => ["::1", "127.0.0.1", "::ffff:127.0.0.1"].includes(ip) ? "Localhost" : ip || "—";
const tone = a => /DELETED|BLOCKED|REJECTED|CANCELLED|SUSPENDED/.test(a) ? "danger" : /HIDDEN|DEACTIVATED/.test(a) ? "amber" : /CREATED|APPROVED|ACTIVATED|RESTORED/.test(a) ? "good" : "neutral";
function Detail({ log, close }) {
  return <Modal title="Chi tiết nhật ký thao tác" wide onClose={close}>
    <div className="sy-al-detail">
      <div className="sy-al-detailhead"><small>SEEYAHH! AUDIT TRAIL</small><h2>{actionLabel(log.action)}</h2><p>{fmtDateTime(log.createdAt)} · Giờ Việt Nam</p></div>
      <div className="sy-al-detailgrid">
        {[["Người thực hiện",log.actorId?.fullName || "Không còn thông tin tài khoản"],["Email",log.actorId?.email],["Đối tượng",entityLabel(log.entity)],["Tên / mã",target(log)],["ID đối tượng",log.entityId],["Mã hành động",log.action],["Địa chỉ IP",log.ip],["ID nhật ký",log._id]].map(([k,v])=><div key={k}><small>{k}</small><p>{v || "—"}</p></div>)}
      </div>
      <h3>Thông tin ghi nhận tại thời điểm thao tác</h3>
      {entries(log).length ? <div className="sy-al-meta">{entries(log).map(([k,v])=><div key={k}><small>{META_KEYS[k] || ({openBookings:"Đơn chưa kết thúc"}[k]) || k}</small><pre>{fmtMeta(v)}</pre></div>)}</div> : <p>Không có dữ liệu chi tiết bổ sung.</p>}
      <p className="sy-al-note">Chỉ đọc. Nhật ký cũ có thể không chứa đầy đủ giá trị trước và sau. Không suy diễn dữ liệu chưa được ghi nhận.</p>
      <button className="sy-al-btn" onClick={close}>Đóng</button>
    </div>
  </Modal>;
}
export default function AdminAuditLogs() {
  const [f,setF] = useState(EMPTY);
  const [text,setText] = useState("");
  const search = useDebounce(text,350);
  const [selected,setSelected] = useState(null);
  const query = useAuditLogs({...f, search});
  const data = query.data;
  const summary = data?.summary;
  const rows = data?.data || [];
  const paging = data?.pagination;
  const set = patch => setF(s=>({...s,...patch,page:patch.page ?? 1}));
  const reset = patch => {setText("");setF({...EMPTY, ...patch});};
  useEffect(()=>{if(!query.isPlaceholderData && paging && f.page>paging.totalPages)setF(s=>({...s,page:paging.totalPages}));},[paging,f.page,query.isPlaceholderData]);
  const entityOptions = [...new Set([...Object.keys(ENTITIES),...(summary?.entities || []).map(x=>x.entity).filter(Boolean)])];
  const actions = [...new Set([...(data?.actions || []).filter(x=>!f.entity||x.entity===f.entity).map(x=>x.action), ...Object.keys(ACTIONS).filter(a=>!f.entity||a.startsWith(f.entity.toUpperCase()+"_"))])];
  const stats = [{title:"Tổng nhật ký",value:summary?.all,Icon:History,patch:{},active:!f.entity&&!f.from&&!f.to&&!f.action&&!text},{title:"Thao tác hôm nay",value:summary?.today,Icon:Clock,patch:{from:day(),to:day()},active:f.from===day()&&f.to===day()&&!f.entity&&!f.action&&!text},{title:"Nhật ký đặt phòng",value:summary?summary.entities.find(x=>x.entity==="Booking")?.count??0:null,Icon:Layers,patch:{entity:"Booking"},active:f.entity==="Booking"&&!f.from&&!f.to&&!f.action&&!text},{title:"Nhật ký tài khoản",value:summary?summary.entities.find(x=>x.entity==="User")?.count??0:null,Icon:ShieldCheck,patch:{entity:"User"},active:f.entity==="User"&&!f.from&&!f.to&&!f.action&&!text}];
  return <div className="sy-admin-audit">
    <header className="sy-al-banner"><div><small>SEEYAHH! ADMIN MANAGEMENT</small><h1>Nhật ký thao tác</h1><p>Tra cứu lịch sử quản trị và theo dõi thay đổi hệ thống.</p></div><button className="sy-al-btn" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={16} className={query.isFetching?"animate-spin":""}/> Làm mới</button></header>
    <div className="sy-al-stats">{stats.map(({title,value,Icon,patch,active},i)=><button key={title} className={`sy-al-stat ${i===0?"primary":""}`} aria-pressed={active} onClick={()=>reset(patch)}><span>{title}<Icon size={18}/></span><strong>{value??"—"}</strong><small>{i===1?"Theo giờ Việt Nam":"Lọc nhanh · Toàn hệ thống"}</small></button>)}</div>
    <section className="sy-al-card">
      <div className="sy-al-heading"><div><h2>Lịch sử hoạt động</h2><p>Chỉ xem, không chỉnh sửa hoặc xóa nhật ký.</p></div><label>Hiển thị <select value={f.limit} onChange={e=>set({limit:Number(e.target.value)})}>{[15,30,50].map(n=><option key={n} value={n}>{n}/trang</option>)}</select></label></div>
      <div className="sy-al-tabs">{["",...entityOptions].map(v=><button key={v} className="sy-al-btn" aria-pressed={f.entity===v} onClick={()=>set({entity:v,action:""})}>{v?entityLabel(v):"Tất cả"} <small>{v?summary?.entities.find(x=>x.entity===v)?.count??(summary?0:"—"):summary?.all??"—"}</small></button>)}</div>
      <div className="sy-al-filters">
        <label className="sy-al-search">Tìm kiếm<div><Search size={16}/><input value={text} maxLength={100} onChange={e=>{setText(e.target.value);set({});}} placeholder="Tên, email, mã đơn, mã ưu đãi, ID..."/></div></label>
        <label>Hành động<select value={f.action} onChange={e=>set({action:e.target.value})}><option value="">Mọi hành động</option>{actions.map(a=><option key={a} value={a}>{actionLabel(a)}</option>)}</select></label>
        <label>Từ ngày<input type="date" value={f.from} max={f.to||undefined} onChange={e=>set({from:e.target.value})}/></label>
        <label>Đến ngày<input type="date" value={f.to} min={f.from||undefined} onChange={e=>set({to:e.target.value})}/></label>
        <label>Sắp xếp<select value={f.sort} onChange={e=>set({sort:e.target.value})}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option></select></label>
      </div>
      <div className="sy-al-heading"><p aria-live="polite">{query.isFetching||search!==text?"Đang tải dữ liệu…":`${paging?.total??0} nhật ký phù hợp`}</p><button className="sy-al-btn" onClick={()=>reset({})}>Đặt lại bộ lọc</button></div>
      <QueryBoundary query={query} isEmpty={!rows.length} emptyText="Không tìm thấy nhật ký phù hợp." height="h-48">
        <div className="sy-al-table"><table><thead><tr>{["Thời gian","Người thực hiện","Hành động","Đối tượng","IP","Thao tác"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(l=><tr key={l._id}>
          <td className="sy-al-time">{fmtDateTime(l.createdAt)}</td><td><strong>{l.actorId?.fullName||"Không rõ"}</strong><small>{l.actorId?.email||"—"}</small></td>
          <td><span className={`sy-al-tag ${tone(l.action)}`} title={l.action}>{actionLabel(l.action)}</span></td><td><strong>{entityLabel(l.entity)}</strong><small title={String(target(l))}>{String(target(l))}</small></td><td title={l.ip}>{ipLabel(l.ip)}</td><td><button className="sy-al-btn" onClick={()=>setSelected(l)}><Eye size={15}/> Chi tiết</button></td>
        </tr>)}</tbody></table></div>
        <Pagination pagination={paging} onChange={page=>set({page})}/>
      </QueryBoundary>
    </section><p className="sy-al-note">Nhật ký phản ánh các thao tác đã được ghi nhận; không phải toàn bộ hoạt động của Customer hoặc Hotel Owner. IP Localhost là kết nối nội bộ.</p>
    {selected&&<Detail log={selected} close={()=>setSelected(null)}/>}
  </div>;
}
