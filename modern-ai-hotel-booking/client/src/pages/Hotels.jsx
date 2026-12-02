import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  MapPin,
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  CalendarDays,
  Users,
  Minus,
  Plus,
  X,
  ArrowRight, LayoutGrid, List, Compass, RotateCcw,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import HotelCard from "../components/hotels/HotelCard";
import FilterDrawer from "../components/filters/FilterDrawer";
import { searchHotels } from "../api/hotelApi";
import { getFilterOptions } from "../api/catalogApi";

const HOTELS_PER_PAGE = 7;

const EMPTY_FILTERS = {
  cities: [],
  hotelTypes: [],
  stars: [],
  minPrice: "",
  maxPrice: "",
  rating: "",
  bedTypes: [],
  amenities: [],
};

const TYPE_LABELS = {
  HOTEL: "Khách sạn",
  RESORT: "Resort",
  VILLA: "Villa",
  APARTMENT: "Căn hộ",
  HOMESTAY: "Homestay",
  BOUTIQUE: "Boutique Hotel",
};

const AMENITY_LABELS = {
  wifi: "Wi-Fi",
  "air-conditioning": "Máy lạnh",
  "smart-tv": "Smart TV",
  bathtub: "Bồn tắm",
};

// Chuyển bộ lọc frontend thành tham số API
const filterParams = (f) => ({
  cities: f.cities.join(",") || undefined,
  hotelType: f.hotelTypes.join(",") || undefined,
  stars: f.stars.join(",") || undefined,
  rating: f.rating || undefined,
  minPrice: f.minPrice !== "" ? f.minPrice : undefined,
  maxPrice: f.maxPrice !== "" ? f.maxPrice : undefined,
  bedTypes: f.bedTypes.join(",") || undefined,
  amenities: f.amenities.join(",") || undefined,
});

// Đọc bộ lọc từ URL
// Hỗ trợ cả URL cũ: city, type
// Và URL chuẩn: cities, hotelType
const filtersFromParams = (params) => ({
  cities: (params.get("cities") || params.get("city") || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),

  hotelTypes: (params.get("hotelType") || params.get("type") || "")
    .split(",")
    .map((v) => v.trim().toUpperCase())
    .filter(Boolean),

  stars: (params.get("stars") || "")
    .split(",")
    .map(Number)
    .filter((v) => Number.isInteger(v) && v >= 1 && v <= 5),

  minPrice: params.get("minPrice") || "",
  maxPrice: params.get("maxPrice") || "",
  rating: params.get("rating") || "",

  bedTypes: (params.get("bedTypes") || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),

  amenities: (params.get("amenities") || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
});

// Ghi bộ lọc vào URL
const writeFiltersToParams = (params, filters) => {
  const next = new URLSearchParams(params);

  // Xóa tham số cũ để tránh trùng lặp
  [
    "city",
    "cities",
    "type",
    "hotelType",
    "stars",
    "rating",
    "minPrice",
    "maxPrice",
    "bedTypes",
    "amenities",
  ].forEach((key) => next.delete(key));

  const values = filterParams(filters);

  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined) {
      next.set(key, String(value));
    }
  });

  next.delete("page"); // Đổi bộ lọc luôn quay về trang đầu
  return next;
};

function Hotels() {
  const [params, setParams] = useSearchParams();

  const queryString = params.toString();
  // Chuyển trang chỉ thay phần hiển thị; không gọi lại API tìm kiếm.
  const searchQueryString = useMemo(() => {
    const query = new URLSearchParams(queryString);
    query.delete("page");
    return query.toString();
  }, [queryString]);

  const requestedPage = Number(params.get("page"));
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;

  const [search, setSearch] = useState(params.get("destination") || "");

  const [checkIn, setCheckIn] = useState(params.get("checkIn") || "");

  const [checkOut, setCheckOut] = useState(params.get("checkOut") || "");

  const [adults, setAdults] = useState(
    Math.max(1, Number(params.get("adults")) || 2),
  );

  const [children, setChildren] = useState(
    Math.max(0, Number(params.get("children")) || 0),
  );

  const [rooms, setRooms] = useState(
    Math.max(1, Number(params.get("rooms")) || 1),
  );

  const [openGuests, setOpenGuests] = useState(false);
  const [dateError, setDateError] = useState("");

  const [view, setView] = useState("list");
  const guestRef = useRef(null);
  useEffect(() => {
    if (!openGuests) return;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !guestRef.current?.contains(event.target)) setOpenGuests(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [openGuests]);

  const [sort, setSort] = useState("recommended");

  const [hotels, setHotels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterLabels, setFilterLabels] = useState({
    cities: {},
    hotelTypes: {},
    amenities: {},
    bedTypes: {},
  });
  useEffect(() => {
    getFilterOptions()
      .then((r) => {
        if (!r.success) return;
        setFilterLabels({
          cities: Object.fromEntries(
            (r.data?.destinations || []).map((x) => [x.value, x.label]),
          ),
          hotelTypes: Object.fromEntries(
            (r.data?.hotelTypes || []).map((x) => [x.value, x.label]),
          ),
          bedTypes: Object.fromEntries((r.data?.bedTypes||[]).flatMap(x=>[...new Set([x.value,...(x.aliases||[])])].map(v=>[v,x.label]))),
          amenities: Object.fromEntries(
            (r.data?.amenities || []).flatMap((x) => [...new Set([x.value,...(x.aliases||[])])].map(v=>[v,x.label])),
          ),
        });
      })
      .catch(() => {});
  }, [isFilterOpen]);

  const [filters, setFilters] = useState(() => filtersFromParams(params));

  const [refreshCount, setRefreshCount] = useState(0);

  // ==========================================
  // 1. ĐỒNG BỘ URL VÀ BỘ LỌC
  // ==========================================

  useEffect(() => {
    const p = new URLSearchParams(searchQueryString);

    setSearch(p.get("destination") || "");
    setCheckIn(p.get("checkIn") || "");
    setCheckOut(p.get("checkOut") || "");

    setAdults(Math.max(1, Number(p.get("adults")) || 2));

    setChildren(Math.max(0, Number(p.get("children")) || 0));

    setRooms(Math.max(1, Number(p.get("rooms")) || 1));

    // Khôi phục bộ lọc khi truy cập URL,
    // tải lại trang hoặc Back / Forward.
    setFilters(filtersFromParams(p));

    setDateError("");
  }, [searchQueryString]);

  // ==========================================
  // 2. GỌI API TÌM KIẾM KHÁCH SẠN
  // ==========================================

  useEffect(() => {
    let cancelled = false;

    const p = new URLSearchParams(searchQueryString);

    const request = {
      destination: p.get("destination") || "",
      destinationId: p.get("destinationId") || undefined,

      ...(p.get("checkIn") && p.get("checkOut")
        ? {
            checkIn: p.get("checkIn"),
            checkOut: p.get("checkOut"),
          }
        : {}),

      adults: p.get("adults") || 2,
      children: p.get("children") || 0,
      rooms: p.get("rooms") || 1,

      ...filterParams(filters),
    };

    setLoading(true);
    setError("");

    searchHotels(request)
      .then((r) => {
        if (!cancelled) {
          setHotels(r.success ? r.data || [] : []);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setHotels([]);

          setError(
            e.response?.data?.message || "Không thể tải danh sách khách sạn.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [searchQueryString, filters, refreshCount]);

  // ==========================================
  // 3. TÌM KIẾM
  // ==========================================

  const handleSearch = () => {
    if (checkIn && checkOut && checkOut <= checkIn) {
      setDateError("Ngày trả phòng phải sau ngày nhận phòng.");
      return;
    }

    setDateError("");
    setOpenGuests(false);

    const next = new URLSearchParams(params);

    next.delete("page");

    // Cập nhật điểm đến
    next.delete("destination");
    next.delete("destinationId");

    if (search.trim()) {
      next.set("destination", search.trim());
    }

    // Cập nhật ngày
    next.delete("checkIn");
    next.delete("checkOut");

    if (checkIn) next.set("checkIn", checkIn);
    if (checkOut) next.set("checkOut", checkOut);

    // Cập nhật số khách và phòng
    if (params.has("adults") || adults !== 2) {
      next.set("adults", String(adults));
    } else {
      next.delete("adults");
    }

    if (params.has("children") || children !== 0) {
      next.set("children", String(children));
    } else {
      next.delete("children");
    }

    if (params.has("rooms") || rooms !== 1) {
      next.set("rooms", String(rooms));
    } else {
      next.delete("rooms");
    }

    // Giữ nguyên bộ lọc đang chọn
    const updated = writeFiltersToParams(next, filters);

    if (updated.toString() === queryString) {
      setRefreshCount((n) => n + 1);
    } else {
      setParams(updated);
    }
  };

  // ==========================================
  // 4. SẮP XẾP
  // ==========================================

  const visible = useMemo(() => {
    const x = [...hotels];

    if (sort === "priceLow") {
      x.sort((a, b) => a.priceFrom - b.priceFrom);
    }

    if (sort === "priceHigh") {
      x.sort((a, b) => b.priceFrom - a.priceFrom);
    }

    if (sort === "rating") {
      x.sort((a, b) => b.averageRating - a.averageRating);
    }

    return x;
  }, [hotels, sort]);

  // ==========================================
  // 4A. PHÂN TRANG (7 KHÁCH SẠN / TRANG)
  // ==========================================

  const totalPages = Math.ceil(visible.length / HOTELS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const pageHotels = useMemo(() => {
    const start = (currentPage - 1) * HOTELS_PER_PAGE;
    return visible.slice(start, start + HOTELS_PER_PAGE);
  }, [visible, currentPage]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 3) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }
    // Giữ trang đầu, trang cuối và các trang sát trang đang xem.
    // Ví dụ trang 1/5: 1 2 … 5.
    const pages = new Set([1, totalPages]);
    for (let n = currentPage - 1; n <= currentPage + 1; n++) {
      if (n >= 1 && n <= totalPages) pages.add(n);
    }
    const ordered = [...pages].sort((a, b) => a - b);
    const result = [];
    ordered.forEach((n, index) => {
      if (index && n - ordered[index - 1] > 1) result.push("...");
      result.push(n);
    });
    return result;
  }, [totalPages, currentPage]);

  const changePage = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage)
      return;
    const next = new URLSearchParams(params);
    if (nextPage === 1) next.delete("page");
    else next.set("page", String(nextPage));
    setParams(next);
    document.getElementById("hotel-results")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  // ==========================================
  // 5. ÁP DỤNG BỘ LỌC
  // ==========================================

  const handleApplyFilters = (next) => {
    const updatedFilters = {
      ...EMPTY_FILTERS,
      ...next,
    };

    setFilters(updatedFilters);

    // Đồng bộ bộ lọc vào URL
    const updatedParams = writeFiltersToParams(params, updatedFilters);

    setParams(updatedParams);

    setIsFilterOpen(false);
  };

  // ==========================================
  // 6. XÓA TỪNG BỘ LỌC
  // ==========================================

  const removeFilter = (key, value) => {
    const updated = {
      ...filters,
      [key]: Array.isArray(filters[key])
        ? filters[key].filter((v) => v !== value)
        : "",
    };

    setFilters(updated);

    setParams(writeFiltersToParams(params, updated));
  };

  // ==========================================
  // 7. DANH SÁCH FILTER CHIP
  // ==========================================

  const selectedChips = [
    ...filters.cities.map((v) => ({
      key: "cities",
      value: v,
      label: filterLabels.cities[v] || v,
    })),

    ...filters.hotelTypes.map((v) => ({
      key: "hotelTypes",
      value: v,
      label: filterLabels.hotelTypes[v] || TYPE_LABELS[v] || v,
    })),

    ...filters.stars.map((v) => ({
      key: "stars",
      value: v,
      label: `${v} sao`,
    })),

    ...(filters.rating
      ? [
          {
            key: "rating",
            value: filters.rating,
            label: `Đánh giá ${filters.rating}+`,
          },
        ]
      : []),

    ...(filters.minPrice !== ""
      ? [
          {
            key: "minPrice",
            value: filters.minPrice,
            label: `Giá từ ${Number(filters.minPrice).toLocaleString(
              "vi-VN",
            )}đ`,
          },
        ]
      : []),

    ...(filters.maxPrice !== ""
      ? [
          {
            key: "maxPrice",
            value: filters.maxPrice,
            label: `Giá đến ${Number(filters.maxPrice).toLocaleString(
              "vi-VN",
            )}đ`,
          },
        ]
      : []),

    ...filters.bedTypes.map((v) => ({
      key: "bedTypes",
      value: v,
      label: filterLabels.bedTypes?.[v] || v,
    })),

    ...filters.amenities.map((v) => ({
      key: "amenities",
      value: v,
      label: filterLabels.amenities[v] || AMENITY_LABELS[v] || v,
    })),
  ];

  // ==========================================
  // 8. GIAO DIỆN
  // ==========================================

  return (
    <div className="sy-hotels-page min-h-screen">
      <Navbar />

      <section className="sy-hotels-hero">
        <div className="sy-hotels-width sy-hotels-hero-copy">
          <nav aria-label="Đường dẫn" className="sy-hotels-breadcrumb"><Link to="/">Trang chủ</Link><span>/</span><span>Khách sạn</span></nav>
          <p className="sy-hotels-kicker">THE SEEYAHH! COLLECTION</p>
          <h1>Tìm một nơi <em>để nhớ.</em></h1>
          <p>Khám phá những không gian lưu trú phù hợp với hành trình của bạn.</p>
        </div>
      </section>
      {/* THANH TÌM KIẾM */}
      <section className="sy-hotel-search">
        <div className="sy-hotels-width sy-hotels-search-wrap">
          <div className="sy-hotels-search-grid">
            {/* Điểm đến */}
            <div className="flex flex-1 items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <MapPin size={19} className="text-blue-600" />

              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-400">Điểm đến</p>

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  aria-label="Điểm đến"
                  placeholder="Bạn muốn đi đâu?"
                  className="w-full bg-transparent text-sm font-semibold text-slate-800 outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Ngày nhận và trả phòng */}
            <div className="flex flex-1 items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <CalendarDays size={19} className="shrink-0 text-blue-600" />

              <label className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-slate-400">
                  Nhận phòng
                </span>

                <input
                  type="date"
                  value={checkIn}
                  onChange={(e) => {
                    const value = e.target.value;

                    setCheckIn(value);

                    if (checkOut && value && checkOut <= value) {
                      setCheckOut("");
                    }

                    setDateError("");
                  }}
                  className="w-full bg-transparent text-sm font-semibold text-slate-800 outline-none"
                />
              </label>

              <div className="h-8 w-px bg-slate-200" />

              <label className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-slate-400">
                  Trả phòng
                </span>

                <input
                  type="date"
                  value={checkOut}
                  min={checkIn || undefined}
                  onChange={(e) => {
                    setCheckOut(e.target.value);
                    setDateError("");
                  }}
                  className="w-full bg-transparent text-sm font-semibold text-slate-800 outline-none"
                />
              </label>
            </div>

            {/* Số khách và phòng */}
            <div ref={guestRef} className="relative shrink-0 sy-hotels-guests">
              <button
                type="button"
                aria-expanded={openGuests}
                onClick={() => setOpenGuests((v) => !v)}
                className="flex w-full items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-left hover:bg-slate-100"
              >
                <Users size={19} className="text-blue-600" />

                <span>
                  <span className="block text-xs font-medium text-slate-400">
                    Khách & phòng
                  </span>

                  <span className="block text-sm font-semibold text-slate-800">
                    {adults + children} người · {rooms} phòng
                  </span>
                </span>

                <ChevronDown size={16} className="text-slate-400" />
              </button>

              {openGuests && (
                <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                  {[
                    {
                      label: "Người lớn",
                      value: adults,
                      set: setAdults,
                      min: 1,
                    },
                    {
                      label: "Trẻ em",
                      value: children,
                      set: setChildren,
                      min: 0,
                    },
                    {
                      label: "Phòng",
                      value: rooms,
                      set: setRooms,
                      min: 1,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0"
                    >
                      <span className="text-sm font-medium text-slate-700">
                        {item.label}
                      </span>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          aria-label={`Giảm ${item.label}`}
                          disabled={item.value <= item.min}
                          onClick={() =>
                            item.set((n) => Math.max(item.min, n - 1))
                          }
                          className="rounded-full border border-slate-200 p-2 disabled:opacity-30"
                        >
                          <Minus size={14} />
                        </button>

                        <span className="w-5 text-center text-sm font-semibold">
                          {item.value}
                        </span>

                        <button
                          type="button"
                          aria-label={`Tăng ${item.label}`}
                          onClick={() => item.set((n) => n + 1)}
                          className="rounded-full border border-slate-200 p-2"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setOpenGuests(false)}
                    className="mt-3 w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Xong
                  </button>
                </div>
              )}
            </div>

            {/* Nút tìm kiếm */}
            <button
              type="button"
              onClick={handleSearch}
              className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition-all hover:bg-blue-700 hover:shadow-lg"
            >
              <Search size={18} />
              Tìm kiếm
            </button>
          </div>
        </div>

        {dateError && (
          <p className="mx-auto max-w-7xl px-6 pb-3 text-sm text-red-600">
            {dateError}
          </p>
        )}
      </section>

      {/* DANH SÁCH KHÁCH SẠN */}
      <main
        id="hotel-results"
        className="sy-hotels-width sy-hotels-results scroll-mt-24"
      >
        {/* Tiêu đề và sắp xếp */}
        <div className="sy-hotels-results-heading">
          <div>
            <p className="sy-hotels-kicker">EXPLORE YOUR STAY</p>
            <h2>Không gian dành cho bạn</h2>

            <p className="mt-2 text-sm text-slate-500" aria-live="polite">
              {loading
                ? "Đang tìm kiếm..."
                : `${visible.length} nơi lưu trú phù hợp`}
            </p>
          </div>

          <div className="sy-hotels-tools">
            <div className="sy-hotels-view" role="group" aria-label="Kiểu hiển thị">
              <button type="button" aria-label="Danh sách" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={18}/></button>
              <button type="button" aria-label="Lưới" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid size={17}/></button>
            </div>
          <div className="relative flex items-center gap-2">
            <span className="text-sm text-slate-500">Sắp xếp:</span>

            <select
              aria-label="Sắp xếp khách sạn"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                const next = new URLSearchParams(params);
                next.delete("page");
                setParams(next);
              }}
              className="appearance-none rounded-xl border border-slate-200 bg-white py-2.5 pl-4 pr-9 text-sm font-medium text-slate-700 outline-none"
            >
              <option value="recommended">Đề xuất</option>

              <option value="rating">Đánh giá cao</option>

              <option value="priceLow">Giá thấp</option>

              <option value="priceHigh">Giá cao</option>
            </select>

            <ChevronDown
              size={15}
              className="pointer-events-none absolute right-3 text-slate-400"
            />
          </div>
          </div>
        </div>

        {/* Bộ lọc và Filter Chips */}
        <div className="sy-hotels-filterbar">
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className="sy-hotels-filter-trigger"
            aria-haspopup="dialog"
            aria-expanded={isFilterOpen}
          >
            <SlidersHorizontal size={15} />
            Bộ lọc {selectedChips.length > 0 && <span>{selectedChips.length}</span>}
          </button>
          {selectedChips.length === 0 && <span className="sy-hotels-filter-hint">Tinh chỉnh theo ngân sách, hạng sao và tiện nghi</span>}

          {selectedChips.map((chip) => (
            <button
              key={`${chip.key}:${chip.value}`}
              type="button"
              onClick={() => removeFilter(chip.key, chip.value)}
              aria-label={`Bỏ lọc ${chip.label}`}
              className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700 hover:bg-blue-100"
            >
              {chip.label}
              <X size={14} />
            </button>
          ))}
          {selectedChips.length > 0 && <button type="button" className="sy-hotels-clear" onClick={() => handleApplyFilters(EMPTY_FILTERS)}><RotateCcw size={14}/> Xóa tất cả</button>}
        </div>

        {/* Thông báo lỗi */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* Kết quả */}
        {loading ? (
          <div className={`sy-hotels-list sy-hotels-${view}`} aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="sy-hotels-skeleton animate-pulse" aria-hidden="true"
              ><div/><section><span/><span/><span/><span/></section></div>
            ))}
          </div>
        ) : visible.length ? (
          <div className={`sy-hotels-list sy-hotels-${view}`}>
            {pageHotels.map((h) => (
              <HotelCard
                key={h._id}
                searchParams={queryString}
                hotel={{
                  ...h,
                  id: h._id,

                  image:
                    h.images?.find((x) => x.isPrimary)?.url ||
                    h.images?.[0]?.url,

                  stars: h.starRating,
                  rating: h.averageRating,
                  reviews: h.reviewCount,
                  price: h.priceFrom,
                  featured: h.isFeatured,
                  roomType: h.roomType?.name,
                  amenities: h.amenities || [],
                }}
              />
            ))}
            {totalPages > 1 && (
              <nav
                aria-label="Phân trang khách sạn"
                className="mt-10 flex flex-col items-center gap-4 border-t border-slate-200 pt-8"
              >
                <p className="text-sm text-slate-500" aria-live="polite">
                  Hiển thị {(currentPage - 1) * HOTELS_PER_PAGE + 1}–
                  {Math.min(currentPage * HOTELS_PER_PAGE, visible.length)}{" "}
                  trong {visible.length} khách sạn
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => changePage(currentPage - 1)}
                    disabled={currentPage === 1}
                    aria-label="Trang trước"
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronsLeft size={17} /> Trước
                  </button>
                  {pageNumbers.map((number, index) =>
                    number === "..." ? (
                      <span
                        key={`ellipsis-${index}`}
                        className="flex h-10 w-7 items-center justify-center text-slate-400"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={number}
                        type="button"
                        onClick={() => changePage(number)}
                        aria-label={`Trang ${number}`}
                        aria-current={
                          number === currentPage ? "page" : undefined
                        }
                        className={`h-10 min-w-10 rounded-xl border px-3 text-sm font-semibold transition ${
                          number === currentPage
                            ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600"
                        }`}
                      >
                        {number}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    onClick={() => changePage(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    aria-label="Trang sau"
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sau <ChevronsRight size={17} />
                  </button>
                </div>
                <span className="text-xs text-slate-400">
                  Trang {currentPage} / {totalPages}
                </span>
              </nav>
            )}
          </div>
        ) : (
          <div className="sy-hotels-empty">
            <Compass size={36}/><h3>{error ? "Chưa thể tải kết quả" : "Chưa tìm thấy nơi lưu trú phù hợp"}</h3>
            <p>{error ? "Hãy thử tải lại danh sách." : "Thử thay đổi điểm đến, ngày lưu trú hoặc bộ lọc để khám phá thêm lựa chọn."}</p>
            {error ? <button type="button" onClick={() => setRefreshCount(n => n + 1)}>Thử lại</button> : <button type="button" onClick={() => setIsFilterOpen(true)}>Điều chỉnh bộ lọc <ArrowRight size={16}/></button>}
          </div>
        )}
      </main>

      {/* FILTER DRAWER */}
      <FilterDrawer
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onApply={handleApplyFilters}
        value={filters}
      />

      <Footer />
    </div>
  );
}

export default Hotels;
