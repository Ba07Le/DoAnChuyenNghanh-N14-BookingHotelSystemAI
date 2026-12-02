import { useEffect, useState } from "react";
import { Lock, Unlock, Search, Users, Building2, ShieldCheck, RefreshCw, Eye, UserRound, CalendarDays, Wallet, Star, History } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useAdminUsers, useAdminUser, useSetUserStatus } from "../../hooks/useAdmin";
import { Badge, QueryBoundary, Pagination, ConfirmModal, Modal, Field, useDebounce, fmtDate, fmtDateTime, money, LABELS } from "../../components/admin/ui";

const roles = ["CUSTOMER", "HOTEL_OWNER", "ADMIN"];
const statuses = ["ACTIVE", "INACTIVE", "BLOCKED"];
const initial = { search: "", role: "", status: "", sort: "newest", page: 1, limit: 10 };
const actions = { USER_BLOCKED: "Khóa tài khoản", USER_ACTIVATED: "Kích hoạt tài khoản", USER_DEACTIVATED: "Ngưng hoạt động", USER_ROLE_CHANGED: "Đổi vai trò" };
const Avatar = ({ user }) => <span className="sy-au-avatar" aria-hidden="true">{(user.fullName || user.email || "?").trim().slice(0, 1).toUpperCase()}</span>;
function UserDetail({ id, onClose }) {
  const q = useAdminUser(id);
  const u = q.data?.data;
  return <Modal title="Hồ sơ người dùng" onClose={onClose} wide>
    <QueryBoundary query={q}>
      {u && <div className="sy-admin-users sy-au-detail">
        <div className="sy-au-profile"><Avatar user={u}/><div className="min-w-0"><h3>{u.fullName || "Người dùng"}</h3><p>{u.email}</p><div className="flex flex-wrap gap-2 mt-2"><Badge value={u.role}/><Badge value={u.status}/></div></div></div>
        <div className="sy-au-detail-stats">
          {[{ label:"Đơn đã đặt", value:u.stats.bookingCount, Icon:CalendarDays },{label:"Tiền thanh toán ghi nhận",value:money(u.stats.totalSpent),Icon:Wallet},{label:"Đánh giá công khai",value:u.stats.reviewCount,Icon:Star}].map(({label,value,Icon})=><div key={label}><Icon size={17}/><span>{label}</span><strong>{value}</strong></div>)}
        </div>
        <p className="sy-au-note">Tiền thanh toán tính trên giao dịch thành công có ngày thanh toán, không gồm MOCK, trên toàn bộ đơn thuộc tài khoản. Không phải tiền thu từ hoạt động sở hữu khách sạn.</p>
        <dl className="sy-au-fields"><Field label="Điện thoại">{u.phone || "—"}</Field><Field label="Ngày đăng ký">{fmtDate(u.createdAt)}</Field><Field label="Xác minh email">{u.emailVerified ? "Đã xác minh" : "Chưa xác minh"}</Field><Field label="ID tài khoản">{u._id}</Field></dl>
        <section><h4>Trạng thái đặt phòng</h4><div className="sy-au-state-grid">{Object.entries(u.stats.bookingStates || {}).map(([status,n])=><span key={status}><Badge value={status}/><b>{n}</b></span>)}</div>{!u.stats.bookingCount && <p className="sy-au-note">Chưa có đơn đặt phòng.</p>}</section>
        <section><h4>5 đơn đặt phòng gần nhất</h4>{u.recentBookings?.length ? <div className="sy-au-list">{u.recentBookings.map(b=><div key={b._id}><div className="min-w-0"><strong>{b.bookingCode}</strong><p>{b.hotelId?.name || "Khách sạn không còn dữ liệu"}</p><p>{fmtDate(b.checkIn)} – {fmtDate(b.checkOut)}</p></div><div className="sy-au-list-end"><strong>{money(b.totalAmount)}</strong><Badge value={b.status}/><Badge value={b.paymentStatus}/></div></div>)}</div>:<p className="sy-au-note">Chưa có đơn đặt phòng.</p>}</section>
        {(u.role === "HOTEL_OWNER" || u.stats.hotelCount > 0) && <section><h4>Khách sạn sở hữu ({u.stats.hotelCount})</h4><p className="sy-au-note">Hiển thị tối đa 5 khách sạn gần nhất.</p><div className="sy-au-list">{u.ownedHotels?.map(h=><div key={h._id}><div><strong>{h.name}</strong><p>{h.address?.city}</p></div><Badge value={h.status}/></div>)}</div>{!u.stats.hotelCount && <p className="sy-au-note">Chưa có khách sạn.</p>}</section>}
        <section><h4 className="flex items-center gap-2"><History size={16}/> Lịch sử quản trị gần đây</h4>{u.activity?.length ? <div className="sy-au-list">{u.activity.map(a=><div key={a._id}><div><strong>{actions[a.action] || a.action}</strong><p>{a.actorId?.fullName || "Quản trị viên không còn dữ liệu"} · {fmtDateTime(a.createdAt)}</p><p>{a.metadata?.reason || "Không có ghi chú"}</p></div><div className="sy-au-list-end"><Badge value={a.metadata?.before}/><Badge value={a.metadata?.after}/></div></div>)}</div>:<p className="sy-au-note">Chưa có nhật ký thay đổi tài khoản.</p>}</section>
      </div>}
    </QueryBoundary>
  </Modal>;
}
export default function AdminUsers() {
  const { user: me } = useAuth();
  const myId = String(me?.id || me?._id);
  const [f, setF] = useState(initial);
  const search = useDebounce(f.search);
  const query = useAdminUsers({ ...f, search });
  const mutation = useSetUserStatus();
  const [target, setTarget] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const set = patch => setF(s=>({...s,...patch,page:patch.page ?? 1}));
  const pagination = query.data?.pagination;
  const summary = query.data?.summary;
  useEffect(()=>{ if (!query.isPlaceholderData && pagination && f.page > pagination.totalPages) setF(s=>({...s,page:pagination.totalPages})); },[f.page,pagination,query.isPlaceholderData]);
  const cards = [{label:"Tổng tài khoản",key:"total",Icon:Users,filter:{}},{label:"Khách hàng",key:"CUSTOMER",Icon:UserRound,filter:{role:"CUSTOMER"}},{label:"Chủ khách sạn",key:"HOTEL_OWNER",Icon:Building2,filter:{role:"HOTEL_OWNER"}},{label:"Đã khóa",key:"BLOCKED",Icon:Lock,filter:{status:"BLOCKED"}}];
  return <div className="sy-admin-users mx-auto max-w-7xl space-y-4">
    <header className="sy-au-head"><div><span className="sy-au-kicker">SEEYAHH! ADMIN MANAGEMENT</span><h1>Quản lý người dùng</h1><p>Quản lý tài khoản, quyền truy cập và lịch sử hoạt động.</p></div><button className="sy-au-btn" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={16} className={query.isFetching?"animate-spin":""}/> Làm mới</button></header>
    <div className="sy-au-cards">{cards.map(({label,key,Icon,filter},i)=>{const active=!f.search&&f.role===(filter.role||"")&&f.status===(filter.status||"");return <button type="button" className={`sy-au-card ${active?"is-active":""} ${i===0?"is-primary":""}`} key={key} aria-pressed={active} onClick={()=>setF({...initial,limit:f.limit,...filter})}><span>{label}<Icon size={19}/></span><strong>{query.isError||!summary?"—":summary[key]}</strong><small>{key==="total"?"Toàn hệ thống":key==="BLOCKED"?"Không thể đăng nhập":"Lọc danh sách"}</small></button>})}</div>
    <div className="sy-au-panel">
      <div className="sy-au-panel-head"><div><h2>Danh sách tài khoản</h2><p>{query.isError?"Không tải được dữ liệu":`${pagination?.total ?? "—"} tài khoản phù hợp`}{query.isFetching?" · Đang cập nhật…":""}</p></div><span className="sy-au-note">{summary&&!query.isError?`${summary.ACTIVE} hoạt động · ${summary.INACTIVE} ngưng hoạt động · ${summary.ADMIN} quản trị viên`:""}</span></div>
      <div className="sy-au-filters"><label className="sy-au-search"><span>Tìm kiếm</span><div><Search size={16}/><input maxLength={100} value={f.search} onChange={e=>set({search:e.target.value})} placeholder="Tên, email, số điện thoại"/></div></label><label>Vai trò<select value={f.role} onChange={e=>set({role:e.target.value})}><option value="">Tất cả</option>{roles.map(r=><option key={r} value={r}>{LABELS[r]}</option>)}</select></label><label>Trạng thái<select value={f.status} onChange={e=>set({status:e.target.value})}><option value="">Tất cả</option>{statuses.map(r=><option key={r} value={r}>{LABELS[r]}</option>)}</select></label><label>Sắp xếp<select value={f.sort} onChange={e=>set({sort:e.target.value})}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="name">Tên A–Z</option></select></label></div>
      <div className="sy-au-filter-foot"><button className="sy-au-link" onClick={()=>setF({...initial,limit:f.limit})}>Đặt lại bộ lọc</button><label>Hiển thị <select value={f.limit} onChange={e=>set({limit:Number(e.target.value)})}>{[10,20,50].map(n=><option key={n}>{n}</option>)}</select> / trang</label></div>
      <QueryBoundary query={query} isEmpty={!query.data?.data?.length} emptyText="Không tìm thấy người dùng phù hợp." height="h-48">
        <div className="sy-au-table-wrap"><table className="sy-au-table"><thead><tr>{["Người dùng","Vai trò","Trạng thái","Đặt phòng","Ngày tạo","Thao tác"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{query.data?.data?.map(u=>{const canToggle=String(u._id)!==myId&&u.role!=="ADMIN";const locked=u.status!=="ACTIVE";return <tr key={u._id}><td><button className="sy-au-person" onClick={()=>setDetailId(u._id)}><Avatar user={u}/><span><strong>{u.fullName || "Người dùng"}</strong><small>{u.email}</small>{u.phone&&<small>{u.phone}</small>}</span></button></td><td><Badge value={u.role}/></td><td><Badge value={u.status}/></td><td>{u.bookingCount}</td><td>{fmtDate(u.createdAt)}</td><td><div className="sy-au-actions"><button className="sy-au-btn" onClick={()=>setDetailId(u._id)}><Eye size={15}/> Chi tiết</button>{canToggle?<button className={`sy-au-btn ${locked?"sy-au-unlock":"sy-au-lock"}`} disabled={mutation.isPending||query.isPlaceholderData} onClick={()=>setTarget({user:u,status:locked?"ACTIVE":"BLOCKED"})}>{locked?<Unlock size={14}/>:<Lock size={14}/>} {locked?"Mở khóa":"Khóa"}</button>:<span className="sy-au-protected"><ShieldCheck size={15}/> Bảo vệ</span>}</div></td></tr>})}</tbody></table></div>
        <Pagination pagination={pagination} onChange={page=>set({page})}/>
      </QueryBoundary>
    </div>
    <p className="sy-au-note flex items-start gap-2"><ShieldCheck size={16} className="shrink-0"/> Khóa tài khoản chỉ vô hiệu hóa quyền truy cập; không tự hủy đặt phòng, thanh toán hoặc ngừng bán khách sạn. Cần xử lý riêng các nghiệp vụ đang phát sinh.</p>
    {target&&<ConfirmModal title={target.status==="BLOCKED"?"Khóa tài khoản":"Mở khóa tài khoản"} description={`${target.user.fullName} (${target.user.email}). ${target.status==="BLOCKED"?"Phiên đăng nhập cũ sẽ bị vô hiệu; dữ liệu nghiệp vụ được giữ nguyên.":"Người dùng có thể đăng nhập lại bằng phiên mới."}`} askReason={target.status==="BLOCKED"} reasonLabel="Lý do khóa (5–500 ký tự)" danger={target.status==="BLOCKED"} confirmLabel={target.status==="BLOCKED"?"Khóa tài khoản":"Mở khóa"} onConfirm={reason=>mutation.mutateAsync({id:target.user._id,status:target.status,reason})} onClose={()=>setTarget(null)}/>}
    {detailId&&<UserDetail id={detailId} onClose={()=>setDetailId(null)}/>}
  </div>;
}
