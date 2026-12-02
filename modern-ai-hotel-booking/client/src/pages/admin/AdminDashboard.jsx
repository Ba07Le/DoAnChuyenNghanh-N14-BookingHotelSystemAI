import { useState } from "react";
import { Link } from "react-router-dom";
import { subDays } from "date-fns";
import { Wallet, CalendarCheck, XCircle, UserPlus, Users, Building2, Hourglass, Sparkles, RefreshCw } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";
import { useOverview, useRevenue, useBookingsByStatus, useTopHotels, useCustomerStats, useCancellation, useAiInsights } from "../../hooks/useAdmin";
import { StatCard, QueryBoundary, money, LABELS, STATUS_COLORS, Pagination, Modal, selectCls, fmtDateTime } from "../../components/admin/ui";

const RANGES = [{ days: 7, label: "7 ngày" }, { days: 30, label: "30 ngày" }, { days: 90, label: "90 ngày" }, { days: 365, label: "12 tháng" }];
const shortMoney = (v) => (v >= 1e9 ? `${(v / 1e9).toFixed(1)} tỷ` : v >= 1e6 ? `${(v / 1e6).toFixed(1)} tr` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : v);

const tickDate = (d) => (d.length === 7 ? d : d.slice(5));
const Card = ({ title, children, className = "" }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm min-w-0 ${className}`}><h2 className="mb-4 font-bold text-slate-900">{title}</h2>{children}</section>
);

export default function AdminDashboard() {
  const [days, setDays] = useState(30);
  const [aiPage, setAiPage] = useState(1);
  const [source, setSource] = useState("");
  const [report, setReport] = useState(null);
  const vnDay = (d) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
  const params = { from: vnDay(subDays(new Date(), days - 1)), to: vnDay(new Date()), groupBy: days > 90 ? "month" : "day" };

  const overview = useOverview(params);
  const revenue = useRevenue(params);
  const byStatus = useBookingsByStatus(params);
  const topHotels = useTopHotels({ ...params, limit: 5 });
  const customers = useCustomerStats({ ...params, limit: 5 });
  const cancel = useCancellation(params);
  const insights = useAiInsights({ page: aiPage, limit: 3, source });
  const m = overview.data?.data?.metrics;
  const t = overview.data?.data?.totals;
  const load = overview.isLoading;
  const ops = overview.data?.data?.operations;
  const reviews = overview.data?.data?.reviews;
  const queries = [overview, revenue, byStatus, topHotels, customers, cancel, insights];
  const refreshing = queries.some(q => q.isFetching);
  const sourceLabel = x => x.source === "AI" ? "AI" : x.source === "RULES" ? "Theo dữ liệu" : "Bản cũ";
  const focusLabel = x => ({all:"Tổng hợp", revenue:"Doanh thu", operations:"Vận hành", reviews:"Trải nghiệm khách hàng"}[x.focus] || "Tổng hợp");

  return (
    <div className="sy-admin-dashboard mx-auto max-w-7xl space-y-5">
      <div className="sy-ad-head flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 p-5">
        <div><p className="mb-1 text-xs font-semibold tracking-wider text-[#087e83]">SEEYAHH! ADMIN MANAGEMENT</p><h1 className="text-2xl font-bold text-slate-900">Tổng quan hệ thống</h1><p className="text-sm text-slate-500">So sánh với kỳ liền trước có cùng độ dài.</p></div>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {RANGES.map((r) => (
            <button key={r.days} onClick={() => setDays(r.days)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${days === r.days ? "bg-[#087e83] text-white" : "text-slate-600"}`}>{r.label}</button>
          ))}
          <button type="button" title="Làm mới dữ liệu" aria-label="Làm mới dữ liệu" disabled={refreshing} onClick={() => queries.forEach(q => q.refetch())} className="rounded-lg border border-slate-200 p-2 text-[#087e83] disabled:opacity-50"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""}/></button>
        </div>
      </div>
      <p className="text-xs text-slate-500">Kỳ báo cáo: {params.from} – {params.to} · Giờ Việt Nam. Tiền thu theo ngày thanh toán, không tính MOCK; đơn theo ngày tạo.</p>

      {overview.isError && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-600">Không tải được số liệu tổng quan.</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={load} icon={Wallet} label="Tiền thu ghi nhận" value={m ? money(m.revenue.value) : "—"} change={m?.revenue.change} accent="text-emerald-600" />
        <StatCard loading={load} icon={CalendarCheck} label="Đặt phòng" value={m?.bookings.value} change={m?.bookings.change} />
        <StatCard loading={load} icon={XCircle} label="Tỷ lệ huỷ" value={`${m?.cancellationRate.value ?? 0}%`} change={m?.cancellationRate.change} unit="pt" badWhenUp accent="text-red-500" />
        <StatCard loading={load} icon={UserPlus} label="Khách hàng mới" value={m?.newCustomers.value} change={m?.newCustomers.change} accent="text-violet-600" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard loading={load} icon={Users} label="Tổng khách hàng" value={t?.totalCustomers} accent="text-slate-600" />
        <StatCard loading={load} icon={Building2} label="Khách sạn đã duyệt" value={t?.approvedHotels} accent="text-slate-600" />
        <Link to="/admin/hotels?status=PENDING_APPROVAL" className="block"><StatCard loading={load} icon={Hourglass} label="Khách sạn chờ duyệt (bấm để xử lý)" value={t?.pendingHotels} accent="text-amber-500" /></Link>
      </div>

      <Card title="Vận hành toàn hệ thống">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          {[ ["Đơn quá hạn",ops?.overdue], ["Cần đối soát tiền",ops?.reviewCount], ["Chưa thanh toán",ops?.unpaid], ["Đang lưu trú",ops?.staying], ["Đánh giá trong kỳ", reviews?.average == null ? "—" : `${reviews.average.toFixed(1)}/5`] ].map(([label,value]) => <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-bold text-[#087e83]">{value ?? "—"}</p>{label === "Đánh giá trong kỳ" && <p className="text-xs text-slate-500">{reviews?.count ?? "—"} đánh giá công khai</p>}</div>)}
        </div>
        <p className="mt-3 text-xs text-slate-500">Bốn chỉ số vận hành là tình trạng hiện tại, không giới hạn theo kỳ. <Link className="font-semibold text-[#087e83]" to="/admin/bookings">Xem quản lý đặt phòng →</Link></p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Tiền thu theo thời gian" className="lg:col-span-2">
          <QueryBoundary query={revenue} height="h-72" isEmpty={!revenue.data?.data?.some((d) => d.revenue > 0)} emptyText="Chưa có doanh thu trong kỳ này.">
            <div className="h-72">
              <ResponsiveContainer>
                <AreaChart data={revenue.data?.data}>
                  <defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#087e83" stopOpacity={0.25} /><stop offset="95%" stopColor="#087e83" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(d) => (d.length === 7 ? d : d.slice(5))} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={shortMoney} width={50} />
                  <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
                    <div className="rounded-lg border bg-white p-2 text-xs shadow">
                      <p className="font-semibold text-slate-900">{label}</p>
                      <p className="text-[#087e83]">Tiền thu: {money(payload[0].payload.revenue)}</p>
                      <p className="text-slate-500">{payload[0].payload.transactions} giao dịch thành công</p>
                    </div>
                  ) : null} />
                  <Area type="linear" dataKey="revenue" stroke="#087e83" strokeWidth={2} fill="url(#rev)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </QueryBoundary>
        </Card>

        <Card title="Trạng thái đặt phòng">
          <QueryBoundary query={byStatus} height="h-72" isEmpty={!byStatus.data?.data?.some((d) => d.count > 0)}>
            <div className="h-72">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byStatus.data?.data?.filter((d) => d.count > 0)} dataKey="count" nameKey="status" innerRadius={55} outerRadius={90} paddingAngle={2}>
                    {byStatus.data?.data?.filter((d) => d.count > 0).map((d) => <Cell key={d.status} fill={STATUS_COLORS[d.status]} />)}
                  </Pie>
                  <Tooltip formatter={(v, n) => [v, LABELS[n]]} />
                  <Legend formatter={(v) => LABELS[v]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </QueryBoundary>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Tỷ lệ huỷ đặt phòng">
          <QueryBoundary query={cancel} height="h-60" isEmpty={!cancel.data?.data?.series?.some((d) => d.total > 0)} emptyText="Chưa có đặt phòng trong kỳ này.">
            <p className="-mt-2 mb-3 text-xs text-slate-500">Cả kỳ: <b className="text-red-500">{cancel.data?.data?.overallRate}%</b> ({cancel.data?.data?.cancelled}/{cancel.data?.data?.total} đơn bị huỷ)</p>
            <div className="h-52">
              <ResponsiveContainer>
                <LineChart data={cancel.data?.data?.series}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={tickDate} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11 }} unit="%" width={40} domain={[0, 100]} />
                  <Tooltip formatter={(v, _n, item) => [`${v}% (${item.payload.cancelled}/${item.payload.total} đơn)`, "Tỷ lệ huỷ"]} />
                  <Line type="linear" dataKey="rate" stroke="#ef4444" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </QueryBoundary>
        </Card>

        <Card title="Khách hàng mới">
          <QueryBoundary query={customers} height="h-60" isEmpty={!customers.data?.data?.newCustomers?.some((d) => d.count > 0)} emptyText="Chưa có khách đăng ký mới trong kỳ này.">
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={customers.data?.data?.newCustomers}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={tickDate} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} width={30} />
                  <Tooltip formatter={(v) => [v, "Khách mới"]} />
                  <Bar dataKey="count" fill="#c49a61" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </QueryBoundary>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Top khách sạn theo tiền thu">
          <QueryBoundary query={topHotels} isEmpty={!topHotels.data?.data?.length}>
            <ol className="divide-y divide-slate-200">
              {topHotels.data?.data?.map((h, i) => (
                <li key={h.hotelId} className="flex items-center gap-3 py-3 text-sm">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e8f5f3] font-bold text-[#087e83]">{i + 1}</span>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{h.name}</p><p className="text-xs text-slate-400">{h.city} · {h.bookings} booking</p></div>
                  <b>{money(h.revenue)}</b>
                </li>
              ))}
            </ol>
          </QueryBoundary>
        </Card>

        <Card title="Khách hàng chi tiêu nhiều nhất">
          <QueryBoundary query={customers} isEmpty={!customers.data?.data?.topCustomers?.length}>
            <ol className="divide-y divide-slate-200">
              {customers.data?.data?.topCustomers?.map((c, i) => (
                <li key={c.userId} className="flex items-center gap-3 py-3 text-sm">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-50 font-bold text-violet-600">{i + 1}</span>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{c.fullName}</p><p className="truncate text-xs text-slate-400">{c.email} · {c.bookings} booking</p></div>
                  <b>{money(c.spent)}</b>
                </li>
              ))}
            </ol>
          </QueryBoundary>
        </Card>
      </div>

      <Card title="Phân tích kinh doanh từ các khách sạn">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">Báo cáo đã lưu từ Hotel Owner · độc lập với kỳ Dashboard.</p>
          <select aria-label="Nguồn báo cáo" className={selectCls} value={source} onChange={e => {setSource(e.target.value); setAiPage(1);}}>
            <option value="">Tất cả nguồn</option><option value="AI">AI</option><option value="RULES">Theo dữ liệu</option><option value="legacy">Bản cũ</option>
          </select>
        </div>
        <QueryBoundary query={insights} isEmpty={!insights.data?.data?.length} emptyText="Chưa có báo cáo phù hợp.">
          <div className="space-y-2" aria-busy={insights.isFetching}>
            {insights.data?.data?.map(x => <article key={x._id} className="sy-ad-report rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2 font-semibold text-[#102d35]"><Sparkles size={17} className="shrink-0 text-[#087e83]"/>{x.hotelId?.name || "Khách sạn không còn thông tin"}</p>
                <span className="rounded-full bg-[#e8f5f3] px-2.5 py-1 text-xs font-semibold text-[#087e83]">{sourceLabel(x)}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{x.period} · {focusLabel(x)} · {fmtDateTime(x.createdAt)}</p>
              <p className="mt-2 line-clamp-2 break-words text-sm text-slate-600">{x.insight || "Chưa có nhận định."}</p>
              <div className="mt-3 flex justify-end"><button type="button" onClick={() => setReport(x)} className="rounded-lg border border-[#c4dddd] bg-white px-3 py-2 text-sm font-semibold text-[#087e83] hover:bg-[#e8f5f3]">Xem báo cáo</button></div>
            </article>)}
          </div>
          <Pagination pagination={insights.data?.pagination} onChange={setAiPage}/>
        </QueryBoundary>
      </Card>
      {report && <Modal title={report.hotelId?.name || "Báo cáo kinh doanh"} wide onClose={() => setReport(null)}>
        <p className="mb-3 text-sm text-slate-500">{sourceLabel(report)} · {focusLabel(report)} · {report.period}</p>
        {(!report.metricVersion || report.metricVersion < 2) && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Báo cáo lịch sử có thể sử dụng cách tính cũ; không dùng để thay thế số liệu hiện tại.</p>}
        <h4 className="mb-2 font-semibold text-[#102d35]">Nhận định</h4><p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{report.insight || "—"}</p>
        <h4 className="mb-2 mt-4 font-semibold text-[#102d35]">Đề xuất hành động</h4>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-600">{report.recommendations?.map((v,i) => <li key={i} className="break-words">{v}</li>)}</ol>
        {!report.recommendations?.length && <p className="text-sm text-slate-500">Chưa có đề xuất.</p>}
      </Modal>}
    </div>
  );
}
