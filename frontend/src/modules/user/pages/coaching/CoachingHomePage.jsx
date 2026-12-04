import { useDebouncedValue } from '../../../../shared/ui/useDebouncedValue';
import React, { useState, useEffect } from "react";
import { FilterSelect } from "../../components/common/FilterSelect";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Video,
  Search,
  ArrowRight,
  BookOpen,
  Award,
  Filter,
  Users,
  ShieldCheck,
  CheckCircle2,
  GraduationCap,
  Layers,
  X
} from "lucide-react";
import { coachingService } from "../../services/coachingService";
import { CourseCard } from "../../components/coaching/CourseCard";
import { Pagination } from "../../components/common/Pagination";
import { useAuth } from "../../context/AuthContext";

export const CoachingHomePage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [query, setQuery] = useState(searchParams.get("q") || "");
  const searchTerm = useDebouncedValue(query); // search once typing pauses
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "All");
  const [selectedClass, setSelectedClass] = useState("All");
  const [selectedSubject, setSelectedSubject] = useState("All");
  const [selectedLanguage, setSelectedLanguage] = useState("All");
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [courses, setCourses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterError, setFilterError] = useState("");
  const [error, setError] = useState(""), [classes, setClasses] = useState([]), [subjects, setSubjects] = useState([]), [languages, setLanguages] = useState([]), [page, setPage] = useState(1), [total, setTotal] = useState(0), [meta, setMeta] = useState(null);

  // Load categories
  useEffect(() => {
    const loadCats = async () => {
      try {
        const [cats, f] = await Promise.all([coachingService.getCategories(), coachingService.getFacets()]);
        setCategories(cats);
        setClasses(f.classes || []);
        setSubjects(f.subjects || []);
        setLanguages(f.languages || []);
        setFilterError("");
      } catch {
        // Courses still load; only the filter choices are missing.
        setFilterError("Course filters could not be loaded. Refresh the page to try again.");
      }
    };
    loadCats();
  }, []);

  useEffect(()=>setPage(1),[selectedCategory,selectedClass,selectedSubject,selectedLanguage,searchTerm]);
  // Fetch courses with filter
  useEffect(() => {
    const controller=new AbortController();
    const fetchCourses = async () => {
      try {
        setLoading(true); setError("");
        const result = await coachingService.getCoursesPage({
          page,
          category: selectedCategory,
          classGrade: selectedClass,
          subject: selectedSubject,
          language: selectedLanguage,
          query: searchTerm,
        },controller.signal);
        setCourses(result.data);
        setTotal(result.meta?.total ?? result.data.length);
        setMeta(result.meta);
      } catch (err) {
        if(err.code!=="ABORTED"){setError(err.message);setCourses([]);}
      } finally {
        if(!controller.signal.aborted)setLoading(false);
      }
    };
    fetchCourses();return()=>controller.abort();
  }, [selectedCategory, selectedClass, selectedSubject, selectedLanguage, searchTerm,page]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearchParams({ q: query, category: selectedCategory });
  };

  return (
    <div className="space-y-3.5 sm:space-y-5 max-w-7xl mx-auto">
      {error && <p role="alert" className="p-3 bg-red-50 border rounded-xl">{error}</p>}
      {filterError && <p role="status" className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">{filterError}</p>}
      {/* 1. Compact Search & Quick Filters Bar */}
      <div className="bg-white rounded-xl border border-[#E6E8EC] p-3 sm:p-4 shadow-2xs space-y-2.5">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#667085]" />
          <input
            type="text"
            placeholder="Search by title, subject (Physics, Math), board..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-20 py-2 rounded-lg bg-[#F7F8FA] border border-[#E6E8EC] text-xs sm:text-sm text-[#0A1D3F] placeholder-[#667085] focus:outline-none focus:border-[#FF8A00] transition"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 rounded-md bg-[#0A1D3F] text-white text-[11px] font-semibold hover:bg-[#133C8B] transition cursor-pointer"
          >
            Search
          </button>
        </form>

        {/* Dropdown Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E6E8EC]/60">
          {/* Board / Category Dropdown */}
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-[#0A1D3F] uppercase tracking-wider flex items-center gap-1.5 truncate">
                <GraduationCap className="w-3.5 h-3.5 text-[#FF8A00] shrink-0" />
                <span>Board / Category</span>
              </label>
              {selectedCategory !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory("All")}
                  className="text-[10px] font-bold text-[#FF8A00] hover:text-[#E67A00] flex items-center gap-0.5 cursor-pointer"
                  title="Reset Category"
                >
                  <span>Reset</span>
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <FilterSelect label="Filter by Category" triggerSize="py-2 rounded-xl" value={selectedCategory} onChange={setSelectedCategory} searchPlaceholder="Search category" options={categories.map(cat => ({ value: cat.id, label: cat.id === "All" ? "All Categories" : cat.name }))} />
          </div>

          {/* Class / Grade Dropdown */}
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-[#0A1D3F] uppercase tracking-wider flex items-center gap-1.5 truncate">
                <Layers className="w-3.5 h-3.5 text-[#133C8B] shrink-0" />
                <span>Class / Grade</span>
              </label>
              {selectedClass !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedClass("All")}
                  className="text-[10px] font-bold text-[#FF8A00] hover:text-[#E67A00] flex items-center gap-0.5 cursor-pointer"
                  title="Reset Class"
                >
                  <span>Reset</span>
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <FilterSelect label="Filter by Class" tone="orange" triggerSize="py-2 rounded-xl" value={selectedClass} onChange={setSelectedClass} searchPlaceholder="Search class" options={[{ value: "All", label: "All Classes" }, ...classes.map(c => ({ value: c.name, label: c.name }))]} />
          </div>
        </div>

        {(subjects.length > 0 || languages.length > 0) && (
          <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowMoreFilters((prev) => !prev)}
              className="text-[11px] font-bold text-[#133C8B] hover:text-[#FF8A00] flex items-center gap-1 cursor-pointer"
            >
              <Filter className="w-3 h-3" />
              <span>{showMoreFilters ? "Hide extra filters" : "More filters (Subject, Language)"}</span>
            </button>
            {(selectedSubject !== "All" || selectedLanguage !== "All") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSubject("All");
                  setSelectedLanguage("All");
                }}
                className="text-[10px] font-bold text-[#FF8A00] hover:text-[#E67A00] cursor-pointer"
              >
                Clear Subject & Language
              </button>
            )}
          </div>
        )}

        {showMoreFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E6E8EC]/60">
            <div className="space-y-1 min-w-0">
              <label className="text-[11px] font-bold text-[#0A1D3F] uppercase tracking-wider block">
                Subject
              </label>
              <FilterSelect label="Filter by Subject" triggerSize="py-2 rounded-xl" value={selectedSubject} onChange={setSelectedSubject} searchPlaceholder="Search subject" options={[{ value: "All", label: "All Subjects" }, ...subjects.map(s => ({ value: s.name, label: s.name }))]} />
            </div>
            <div className="space-y-1 min-w-0">
              <label className="text-[11px] font-bold text-[#0A1D3F] uppercase tracking-wider block">
                Language
              </label>
              <FilterSelect label="Filter by Language" tone="orange" triggerSize="py-2 rounded-xl" value={selectedLanguage} onChange={setSelectedLanguage} searchPlaceholder="Search language" options={[{ value: "All", label: "All Languages" }, ...languages.map(l => ({ value: l.name, label: l.name }))]} />
            </div>
          </div>
        )}
      </div>

      {/* 2. Available Courses Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#0A1D3F] leading-tight">
              Available Courses
            </h2>
            <span className="text-[11px] font-bold text-[#667085] bg-gray-100 px-2 py-0.5 rounded-md border border-[#E6E8EC]">
              {courses.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              to="/coaching/select"
              className="px-2.5 py-1 rounded-md bg-[#FF8A00] hover:bg-[#E67C00] text-white font-bold text-[11px] flex items-center gap-1 shadow-2xs transition active:scale-95"
            >
              <span>Course Selector</span>
            </Link>

            {user && <Link
              to="/coaching/my-courses"
              className="px-2.5 py-1 rounded-md bg-white hover:bg-gray-50 text-[#0A1D3F] border border-[#E6E8EC] font-bold text-[11px] flex items-center gap-1 shadow-2xs transition active:scale-95"
            >
              <span>My courses</span>
            </Link>}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white rounded-xl border border-[#E6E8EC] h-72 animate-pulse p-3 space-y-3"
              >
                <div className="bg-[#E6E8EC] h-36 rounded-lg w-full" />
                <div className="h-4 bg-[#E6E8EC] rounded w-3/4" />
                <div className="h-3 bg-[#E6E8EC] rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E6E8EC] p-8 text-center space-y-2.5 shadow-2xs">
            <div className="w-12 h-12 rounded-xl bg-[#0A1D3F]/5 text-[#0A1D3F] flex items-center justify-center mx-auto">
              <Video className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-[#0A1D3F]">No Courses Match Your Criteria</h3>
            <p className="text-xs text-[#667085] max-w-sm mx-auto">
              Try adjusting your search query, selecting "All Courses", or explore our full course selector.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCategory("All");
                setSelectedClass("All");
                setSelectedSubject("All");
                setSelectedLanguage("All");
                if (searchParams.toString()) setSearchParams({}, { replace: true });
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#0A1D3F] text-white font-bold text-xs cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
            <Pagination meta={meta} onChange={setPage} loading={loading} />
          </div>
        )}
      </div>

      {/* 3. Highlights / Protected Learning Features Banner */}
      <div className="bg-white rounded-xl border border-[#E6E8EC] p-3.5 sm:p-5 shadow-2xs grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#133C8B]/10 text-[#133C8B] flex items-center justify-center shrink-0">
            <Video className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <h4 className="font-bold text-xs sm:text-sm text-[#0A1D3F]">
              Protected Video Lectures
            </h4>
            <p className="text-[11px] text-[#667085] leading-relaxed">
              High-definition classes with watermarked single-device viewing.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#FF8A00]/10 text-[#FF8A00] flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <h4 className="font-bold text-xs sm:text-sm text-[#0A1D3F]">
              Digital Study Materials
            </h4>
            <p className="text-[11px] text-[#667085] leading-relaxed">
              Curated workbooks, formula cheat sheets, and board question banks.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#17B26A]/10 text-[#17B26A] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <h4 className="font-bold text-xs sm:text-sm text-[#0A1D3F]">
              Student Progress Tracking
            </h4>
            <p className="text-[11px] text-[#667085] leading-relaxed">
              Keep tab on finished lectures and chapter percentage dashboards.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
