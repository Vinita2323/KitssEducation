import { LessonVideo } from '../../components/coaching/LessonVideo';
import { PdfCanvas } from '../../components/coaching/PdfCanvas';
import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Play,
  Lock,
  List
} from "lucide-react";
import { coachingService } from "../../services/coachingService";
import { useToast } from "../../context/ToastContext";

export const LecturePlayerPage = () => {
  const { id: courseId, lectureId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { showSuccess, showInfo } = useToast();

  const [course, setCourse] = useState(null);
  const [currentLecture, setCurrentLecture] = useState(null);
  const [currentSubject, setCurrentSubject] = useState(location.state?.subjectName || "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active=true; const controller=new AbortController();
    const loadLectureData = async () => {
      try {
        setLoading(true);setError('');setCurrentLecture(null);setCourse(null);
        const courseData = await coachingService.getCourseById(courseId,controller.signal);

        if(!active)return;
        setCourse(courseData);

        // Find current lecture
        let foundLecture = null;
        let foundSubject = "";

        (courseData.subjectsData || []).forEach((subj) => {
          (subj.lectures || []).forEach((lec) => {
            if (lec.id === lectureId) {
              foundLecture = lec;
              foundSubject = subj.subjectName;
            }
          });
        });

        if (!foundLecture) throw new Error("Lesson not found in this course");
        const resource=await coachingService.getLesson(courseId,lectureId,controller.signal);
        if(!active)return;
        if(courseData.isEnrolled&&!foundLecture.progress)await coachingService.updateLectureProgress(courseId,lectureId,"In Progress",0);
        if(!active)return;
        setCurrentLecture({...foundLecture,...resource,isCompleted:foundLecture.isCompleted});
        setCurrentSubject(foundSubject);
      } catch (err) {
        if (active) setError(err.message || 'This lesson is unavailable. Please retry.');
      } finally {
        if(active)setLoading(false);
      }
    };

    loadLectureData();return()=>{active=false;controller.abort();};
  }, [courseId, lectureId]);

  const handleLectureSelect = (lec, subjectName) => {

    navigate(`/coaching/${courseId}/lecture/${lec.id}`, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleCompletion = async () => {
    if (!currentLecture) return;
    const newStatus = currentLecture.isCompleted ? "In Progress" : "Completed";

    try { await coachingService.updateLectureProgress(courseId, currentLecture.id, newStatus); } catch (e) { showInfo(e.message); return; }
    setCurrentLecture({ ...currentLecture, isCompleted: !currentLecture.isCompleted });

    if (newStatus === "Completed") {
      showSuccess("Lecture marked as completed! Progress updated.");
    } else {
      showInfo("Lecture status marked as in-progress.");
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto p-6 space-y-4">
        <div className="h-10 bg-gray-200 rounded w-1/3 animate-pulse" />
        <div className="aspect-16/9 bg-gray-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!currentLecture || !course) {
    return (
      <div className="max-w-md mx-auto p-10 text-center bg-white rounded-2xl border border-[#E6E8EC] card-shadow space-y-3">
        <h3 className="font-bold text-base text-[#0A1D3F]">Lecture Not Found</h3>
        {error && <p role="alert" className="text-sm text-[#667085]">{error}</p>}
        <Link
          to={`/coaching/${courseId}/dashboard`}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#FF8A00]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  // Course Subscription Expiry Lock Guard
  if (course.isExpired && !currentLecture.previewAllowed) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 text-center bg-white rounded-2xl border border-red-200 card-shadow space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 mx-auto flex items-center justify-center text-red-600">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-1.5">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-red-100 text-red-700">
            Subscription Expired
          </span>
          <h2 className="text-xl font-black text-[#0A1D3F]">
            Course Access Expired
          </h2>
          <p className="text-xs text-[#667085] leading-relaxed max-w-sm mx-auto">
            Your subscription to <span className="font-semibold text-[#0A1D3F]">{course.title}</span> expired on {course.expiryDate}. Please renew your subscription pass to continue streaming protected video lectures.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
          <button
            type="button"
            onClick={() => navigate(`/coaching/${courseId}/subscribe`)}
            className="px-5 py-2.5 rounded-xl bg-[#FF8A00] hover:bg-[#E67C00] text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer"
          >
            Renew Course Subscription
          </button>
          <Link
            to={`/coaching/${courseId}/dashboard`}
            className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#0A1D3F] font-semibold text-xs transition"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const renderPlaylistItems = (variant = "light") => {
    const isDark = variant === "dark";
    return (
      <div className="space-y-3">
        {(course.subjectsData || []).map((subj, sIdx) => (
          <div key={sIdx} className="space-y-1.5">
            <div
              className={`flex items-center gap-2 text-xs font-bold ${
                isDark ? "text-white/90" : "text-[#0A1D3F]"
              }`}
            >
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: subj.color || "#FF8A00" }}
              />
              <span>{subj.subjectName}</span>
            </div>

            <div className="space-y-1">
              {(subj.lectures || []).map((lec) => {
                const isSelected = currentLecture.id === lec.id;
                return (
                  <button
                    key={lec.id}
                    type="button"
                    disabled={lec.isLocked}
                    onClick={() => {
                      if (!lec.isLocked) {
                        handleLectureSelect(lec, subj.subjectName);
                      }
                    }}
                    className={`w-full p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition text-left ${
                      isSelected
                        ? isDark
                          ? "bg-[#FF8A00] text-white border-[#FF8A00]"
                          : "bg-[#0A1D3F] text-white border-[#0A1D3F]"
                        : lec.isLocked
                        ? isDark
                          ? "bg-white/5 border-white/10 opacity-50 cursor-not-allowed text-white/50"
                          : "bg-[#F7F8FA] border-[#E6E8EC] opacity-60 cursor-not-allowed text-[#667085]"
                        : isDark
                        ? "bg-white/5 border-white/10 hover:bg-white/10 text-white/90"
                        : "bg-white border-[#E6E8EC] hover:bg-[#F7F8FA] text-[#0A1D3F]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {lec.isLocked ? (
                        <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      ) : lec.isCompleted ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#17B26A]" />
                      ) : (
                        <Play
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? "fill-current" : "opacity-60"
                          }`}
                        />
                      )}
                      <span className="truncate font-medium">{lec.title}</span>
                    </div>
                    <span className="text-[10px] opacity-70 shrink-0 font-mono">
                      {lec.duration}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 sm:space-y-5">
      <nav className="flex flex-wrap gap-2 text-xs">{(()=>{const lessons=(course.subjectsData??[]).flatMap(s=>s.lectures??[]).filter(l=>!l.isLocked),index=lessons.findIndex(l=>l.id===lectureId);return <>{index>0&&<Link className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E8EC] hover:border-[#FF8A00] text-[#0A1D3F] font-semibold shadow-2xs transition" to={`/coaching/${courseId}/lecture/${lessons[index-1].id}`}>&larr; Previous lesson</Link>}{index>=0&&index<lessons.length-1&&<Link className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E8EC] hover:border-[#FF8A00] text-[#0A1D3F] font-semibold shadow-2xs transition ml-auto" to={`/coaching/${courseId}/lecture/${lessons[index+1].id}`}>Next lesson &rarr;</Link>}</>;})()}</nav>
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#E6E8EC]">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={course.isEnrolled ? `/coaching/${courseId}/dashboard` : `/coaching/${courseId}`}
            className="p-2 rounded-xl bg-white border border-[#E6E8EC] hover:bg-[#F7F8FA] text-[#0A1D3F] transition card-shadow shrink-0"
            title={course.isEnrolled ? "Back to Course Dashboard" : "Back to Course Details"}
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#667085]">
              <span className="font-bold text-[#0A1D3F] truncate">{course.title}</span>
              <span>•</span>
              <span className="font-semibold text-[#FF8A00] shrink-0">{currentSubject}</span>
            </div>
            <h1 className="text-base sm:text-xl font-black text-[#0A1D3F] truncate max-w-xl">
              {currentLecture.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={handleToggleCompletion}
            disabled={!course.isEnrolled}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs ${
              currentLecture.isCompleted
                ? "bg-[#17B26A] text-white"
                : "bg-white border border-[#E6E8EC] text-[#0A1D3F] hover:bg-[#F7F8FA]"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{currentLecture.isCompleted ? "Completed ✓" : "Mark as Completed"}</span>
          </button>
        </div>
      </div>

      {/*
        Mobile / portrait: video → class list (fills space) → notes
        Desktop: video+notes | playlist sidebar
      */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-2 space-y-4 order-1">
          <section className="rounded-2xl border border-[#E6E8EC] bg-white p-4 sm:p-6 space-y-4">
            <h2 className="font-bold text-[#0A1D3F]">{currentLecture.title}</h2>
            {currentLecture.content&&<div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{currentLecture.content}</div>}
            {currentLecture.media&&<PdfCanvas title="Lesson document" url={currentLecture.media.url} pageCount={currentLecture.media.pageCount}/>}
            {currentLecture.video&&<LessonVideo key={currentLecture.id + currentLecture.video.assetId} courseId={courseId} lesson={currentLecture} canSave={course.isEnrolled}/> }
          </section>

          {/* Notes — desktop under video; on mobile after class list */}
          <div className="hidden lg:block bg-white rounded-2xl border border-[#E6E8EC] p-5 card-shadow space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF8A00]">
                  Lesson Concept Overview
                </span>
                <h3 className="font-black text-base text-[#0A1D3F]">
                  {currentLecture.title}
                </h3>
              </div>
              <span className="text-xs font-semibold text-[#667085] bg-[#F7F8FA] px-2.5 py-1 rounded-full border border-[#E6E8EC] shrink-0">
                Duration: {currentLecture.video?.durationSeconds ? Math.ceil(currentLecture.video.durationSeconds) + ' seconds' : currentLecture.duration || 'Not provided'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
              {currentLecture.description || currentLecture.summary ||
                "No lesson summary has been published."}
            </p>
            <div className="pt-3 border-t border-[#E6E8EC] flex items-center justify-between text-xs text-[#0A1D3F]">
              <span className="font-semibold text-[#667085]">
                Instructor: <strong>{currentLecture.teacher || course.teacher}</strong>
              </span>
              <span className="text-[#17B26A] font-bold">Protected Classroom Mode</span>
            </div>
          </div>
        </div>

        {/* Class list — directly under video on phone (portrait), sidebar on desktop */}
        <div className="order-2 lg:order-none lg:col-span-1 bg-white rounded-2xl border border-[#E6E8EC] p-4 card-shadow space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#E6E8EC]">
            <h3 className="font-black text-sm text-[#0A1D3F] flex items-center gap-1.5">
              <List className="w-4 h-4 text-[#FF8A00]" />
              <span>Class list</span>
            </h3>
            <span className="text-[11px] font-bold text-[#667085]">
              {course.lecturesCount} Lessons
            </span>
          </div>
          <div className="space-y-1 max-h-[min(58vh,520px)] lg:max-h-[580px] overflow-y-auto pr-1">
            {renderPlaylistItems("light")}
          </div>
        </div>

        {/* Notes on mobile after class list */}
        <div className="order-3 lg:hidden bg-white rounded-2xl border border-[#E6E8EC] p-4 card-shadow space-y-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF8A00]">
              Lesson Concept Overview
            </span>
            <h3 className="font-black text-sm text-[#0A1D3F]">{currentLecture.title}</h3>
          </div>
          <p className="text-xs text-[#667085] leading-relaxed">
            {currentLecture.description || currentLecture.summary ||
              "No lesson summary has been published."}
          </p>
        </div>
      </div>
    </div>
  );
};
