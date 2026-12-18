import { placeholderImages } from '../../../../shared/ui/placeholders';
import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  X,
  CheckCircle2,
  Building2,
  GraduationCap,
  User,
  ArrowRight,
  ArrowLeft,
  Calendar,
  Phone,
  Mail,
  MapPin,
  FileText,
  Copy,
  Check
} from "lucide-react";
import { collegeService } from "../../services/collegeService";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { RegistrationAccount } from "../auth/RegistrationAccount";
import { PrimaryButton, SecondaryButton } from "../common/PrimaryButton";
import { SearchableSelect } from "../common/SearchableSelect";
import { isPhoneNumber, PHONE_HINT, PHONE_MAX_LENGTH } from "../../../../shared/validation/phone";



const toDateInputValue = (value) => {
  if (!value) return "";
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const match = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  return "";
};

const qualificationFromRegistration = profile => profile?.educationalQualification || '';

const detailsFromRegistration = (profile) => ({
  fullName: profile?.name || "",
  mobileNumber: profile?.phone || profile?.callingNo || "",
  email: profile?.email || "",
  dob: toDateInputValue(profile?.dob),
  city: profile?.city || profile?.district || "",
  educationalQualification: qualificationFromRegistration(profile),
  passingYear: profile?.passingYear || "",
  additionalInfo: "",
});

export const AdmissionApplicationModal = ({
  isOpen,
  onClose,
  preselectedCollegeId = "",
  preselectedCourseId = "",
  onSuccess
}) => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());
  const [qualifications, setQualifications] = useState([]);
  useEffect(() => { if (isOpen) { setSubmissionKey(crypto.randomUUID()); collegeService.getTaxonomies('qualification').then(setQualifications).catch(error => showError(error.message)); } }, [isOpen]);
  const [submitting, setSubmitting] = useState(false);

  // Data lists
  const [colleges, setColleges] = useState([]);
  const [courses, setCourses] = useState([]);

  // Form state
  const [selectedCollegeId, setSelectedCollegeId] = useState(preselectedCollegeId);
  const [selectedCourseId, setSelectedCourseId] = useState(preselectedCourseId);

  const [studentDetails, setStudentDetails] = useState(() => detailsFromRegistration(user));
  const filledProfileKey = useRef("");

  // Success result
  const [submissionResult, setSubmissionResult] = useState(null);
  const [copied, setCopied] = useState(false);

  // A college or course already chosen on the listing is locked in.
  // Adjust during render so the college picker never flashes on screen.
  const minStep =
    preselectedCollegeId && preselectedCourseId ? 3 : preselectedCollegeId ? 2 : 1;

  if (isOpen && !submissionResult && step < minStep) {
    setStep(minStep);
  }
  if (isOpen && preselectedCollegeId && selectedCollegeId !== preselectedCollegeId) {
    setSelectedCollegeId(preselectedCollegeId);
    setSelectedCourseId(preselectedCourseId || "");
  }

  // Initialize data and pre-fill user profile
  useEffect(() => {
    if (!isOpen) {
      filledProfileKey.current = "";
      return;
    }

    if (preselectedCollegeId) setSelectedCollegeId(preselectedCollegeId);
    if (preselectedCourseId) setSelectedCourseId(preselectedCourseId);

    // Fill personal details from the student registration profile once per open, keeping non-empty guest input.
    const profileKey = user?.id || user?.email || "";
    if (profileKey && filledProfileKey.current !== profileKey) {
      filledProfileKey.current = profileKey;
      setStudentDetails((prev) => {
        const fromUser = detailsFromRegistration(user);
        const kept = Object.fromEntries(
          Object.entries(prev).filter(([, value]) => Boolean(String(value || "").trim()))
        );
        return { ...fromUser, ...kept };
      });
    }

    // Fetch colleges
    const fetchColleges = async () => {
      try {
        setLoading(true);
        const data = await collegeService.getColleges();
        setColleges(data);
      } catch (err) {
        showError("Colleges could not be loaded: " + (err?.message || "please close and reopen this form."));
      } finally {
        setLoading(false);
      }
    };
    fetchColleges();
  }, [isOpen, preselectedCollegeId, preselectedCourseId, user?.id]);

  // Load courses whenever selectedCollegeId changes
  useEffect(() => {
    if (!selectedCollegeId) {
      setCourses([]);
      return;
    }
    const fetchCourses = async () => {
      try {
        setLoading(true);
        const college = await collegeService.getCollegeById(selectedCollegeId);
        setCourses((college?.courses || []).filter(course => course.admissionStatus === 'Open'));
      } catch (err) {
        setCourses([]);
        showError("Courses for this college could not be loaded: " + (err?.message || "please choose the college again."));
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, [selectedCollegeId]);

  // Lock background page scroll when modal is open
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;

    // Compensate for scrollbar disappearance to prevent layout shift
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
    };
  }, [isOpen]);

  const selectedCollege = colleges.find(
    (c) => String(c._id || c.id) === String(selectedCollegeId)
  );
  const selectedCourse = courses.find(
    (crs) => String(crs._id || crs.id) === String(selectedCourseId)
  );

  const handleInputChange = (field, value) => {
    setStudentDetails((prev) => ({ ...prev, [field]: value }));
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!selectedCollegeId) {
        showError("Please select a partner college.");
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!selectedCourseId) {
        showError("Please select a course to apply for.");
        return;
      }
      setStep(3);
    } else if (step === 3) {
      if (!studentDetails.fullName.trim()) {
        showError("Please enter your full name.");
        return;
      }
      if (!studentDetails.mobileNumber.trim()) {
        showError("Please enter your mobile number.");
        return;
      }
      if (!isPhoneNumber(studentDetails.mobileNumber)) {
        showError(PHONE_HINT);
        return;
      }
      if (!studentDetails.email.trim()) {
        showError("Please enter your email address.");
        return;
      }
      setStep(4);
    }
  };

  const handlePrevStep = () => {
    if (step > minStep) setStep(step - 1);
  };

  const handleSubmitApplication = async () => {
    try {
      if (!user) { showError("Sign in with a verified account before submitting an admission enquiry."); return; }
      setSubmitting(true);
      const payload = {
        collegeId: selectedCollegeId,
        courseId: selectedCourseId,
        idempotencyKey: submissionKey,
        studentDetails,
      };

      const res = await collegeService.submitApplication(payload);
      setSubmissionResult(res);
      showSuccess("Application submitted successfully!");
      if (onSuccess) onSuccess(res);
    } catch (err) {
      showError(err.message || "Failed to submit application");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = () => {
    if (submissionResult?.applicationId) {
      navigator.clipboard.writeText(submissionResult.applicationId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleModalClose = () => {
    setSubmissionResult(null);
    setSelectedCollegeId(preselectedCollegeId || "");
    setSelectedCourseId(preselectedCourseId || "");
    setStep(1);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Admission application" className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overscroll-contain">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0A1D3F]/60 backdrop-blur-xs transition-opacity"
        onClick={handleModalClose}
        onTouchMove={(e) => e.preventDefault()}
      />

      {/* Modal Dialog */}
      <div className="relative bg-white w-full max-w-xl rounded-2xl sm:rounded-3xl shadow-2xl border border-[#E6E8EC] z-10 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200 overscroll-contain">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[#E6E8EC] bg-white sticky top-0 z-10">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#FF8A00]">
              Partner College Admissions
            </span>
            <h3 className="text-sm sm:text-base font-bold text-[#0A1D3F] leading-tight">
              {submissionResult ? "Application Submitted" : "Admission Application & Enquiry"}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={handleModalClose}
            className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-step progress bar (if not finished) */}
        {!submissionResult && (
          <div className="px-4 sm:px-5 pt-2.5 pb-2 bg-[#F7F8FA] border-b border-[#E6E8EC]">
            <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold text-[#667085] mb-1.5 whitespace-nowrap gap-1">
              <span className={step >= 1 ? "text-[#0A1D3F] font-bold" : ""}>1. College</span>
              <span className={step >= 2 ? "text-[#0A1D3F] font-bold" : ""}>2. Course</span>
              <span className={step >= 3 ? "text-[#0A1D3F] font-bold" : ""}>3. Details</span>
              <span className={step >= 4 ? "text-[#0A1D3F] font-bold" : ""}>4. Summary</span>
            </div>
            <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[#FF8A00] h-full transition-all duration-300 rounded-full"
                style={{ width: `${(step / 4) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Body Content */}
        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3">
          {submissionResult ? (
            /* SUCCESS CONFIRMATION SCREEN */
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h4 className="text-lg font-bold text-[#0A1D3F]">
                  Application Received!
                </h4>
                <p className="text-xs sm:text-sm text-[#667085] mt-1 max-w-md mx-auto leading-relaxed">
                  Your admission enquiry has been submitted successfully. Our admission team will contact you shortly.
                </p>
              </div>

              {/* Reference ID Card */}
              <div className="bg-[#F7F8FA] border border-[#E6E8EC] rounded-2xl p-4 max-w-md mx-auto text-left space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#667085]">Application Reference ID</span>
                  <button
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#FF8A00] hover:text-[#E67C00] transition"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <div className="text-lg font-extrabold text-[#0A1D3F] tracking-wide font-mono">
                  {submissionResult.applicationId}
                </div>
                <div className="pt-2 border-t border-gray-200 text-xs text-[#667085] space-y-1">
                  <div>
                    <strong className="text-[#0A1D3F]">College:</strong> {selectedCollege?.name}
                  </div>
                  <div>
                    <strong className="text-[#0A1D3F]">Course:</strong> {selectedCourse?.courseName}
                  </div>
                </div>
              </div>

              <div className="pt-3 space-y-2">
                <PrimaryButton variant="navy" fullWidth onClick={handleModalClose}>
                  Done
                </PrimaryButton>
                <Link
                  to="/my-applications"
                  onClick={handleModalClose}
                  className="inline-block text-xs font-semibold text-[#FF8A00] hover:underline"
                >
                  Track Application Status in My Applications
                </Link>
              </div>
            </div>
          ) : (
            /* 4-STEP WIZARD */
            <>
              {!user && (
                <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  You can choose a course and fill in your details now; you will sign in or verify your account on the final step before submitting.
                </p>
              )}
              {/* STEP 1: SELECT COLLEGE */}
              {step === 1 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#FF8A00]" />
                    <label className="text-xs font-bold text-[#0A1D3F] uppercase tracking-wider">
                      Step 1: Choose Partner College
                    </label>
                  </div>

                  {loading ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {colleges.map((col) => {
                        const colId = col._id || col.id;
                        const isSelected = String(selectedCollegeId) === String(colId);
                        return (
                          <div
                            key={colId}
                            onClick={() => {
                              setSelectedCollegeId(colId);
                              setSelectedCourseId(""); // reset course selection when college changes
                            }}
                            className={`flex items-center gap-2.5 p-2.5 sm:p-3 rounded-xl border cursor-pointer transition-all duration-150 ${
                              isSelected
                                ? "border-[#FF8A00] bg-orange-50/60 shadow-xs ring-1 ring-[#FF8A00]"
                                : "border-[#E6E8EC] hover:border-gray-300 hover:bg-gray-50/80"
                            }`}
                          >
                            <img
                              src={col.logo || placeholderImages.college}
                              alt={col.name}
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = placeholderImages.college;
                              }}
                              className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <h4 className="text-xs sm:text-sm font-bold text-[#0A1D3F] truncate">
                                {col.name}
                              </h4>
                              <p className="text-[11px] text-[#667085] truncate mt-0.5">
                                {col.location || col.city} • {col.collegeType}
                              </p>
                            </div>
                            <input
                              type="radio"
                              name="partnerCollege"
                              checked={isSelected}
                              onChange={() => {}}
                              className="accent-[#FF8A00] w-3.5 h-3.5 shrink-0 cursor-pointer"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: SELECT COURSE */}
              {step === 2 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-[#FF8A00]" />
                      <label className="text-xs font-bold text-[#0A1D3F] uppercase tracking-wider">
                        Step 2: Choose Course / Program
                      </label>
                    </div>
                    {selectedCollege && (
                      <span className="text-[11px] text-[#667085] truncate max-w-[180px]">
                        {selectedCollege.name}
                      </span>
                    )}
                  </div>

                  {loading ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : courses.length === 0 ? (
                    <div className="p-5 text-center bg-gray-50 rounded-xl border border-gray-200">
                      <p className="text-xs text-[#667085]">
                        No active courses currently listed for this college. Please choose another partner college.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {courses.map((crs) => {
                        const crsId = crs._id || crs.id;
                        const isSelected = String(selectedCourseId) === String(crsId);
                        return (
                          <div
                            key={crsId}
                            onClick={() => setSelectedCourseId(crsId)}
                            className={`p-2.5 sm:p-3 rounded-xl border cursor-pointer transition-all duration-150 ${
                              isSelected
                                ? "border-[#FF8A00] bg-orange-50/60 shadow-xs ring-1 ring-[#FF8A00]"
                                : "border-[#E6E8EC] hover:border-gray-300 hover:bg-gray-50/80"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0A1D3F] text-white leading-none">
                                    {crs.degreeType}
                                  </span>
                                  <span className="text-[11px] text-[#667085] leading-none">
                                    {crs.duration}
                                  </span>
                                  <span className="text-gray-300 text-[10px]">•</span>
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 leading-none">
                                    Seats: {crs.availableSeats ?? "Not supplied"}
                                  </span>
                                </div>
                                <h4 className="text-xs sm:text-sm font-bold text-[#0A1D3F] leading-snug">
                                  {crs.courseName}
                                </h4>
                                {crs.eligibility && (
                                  <p className="text-[11px] text-[#667085] mt-0.5 line-clamp-1">
                                    Eligibility: {crs.eligibility}
                                  </p>
                                )}
                              </div>
                              <div className="text-right shrink-0 flex flex-col items-end justify-between self-stretch">
                                <div>
                                  <div className="text-xs sm:text-sm font-extrabold text-[#0A1D3F] leading-tight">
                                    {crs.fee === 0 ? "Free" : crs.fee ? `₹${crs.fee.toLocaleString("en-IN")}` : "Contact"}
                                  </div>
                                  {crs.fee > 0 && <span className="text-[10px] text-[#667085]">Per Year</span>}
                                </div>
                                <input
                                  type="radio"
                                  name="partnerCourse"
                                  checked={isSelected}
                                  onChange={() => {}}
                                  className="accent-[#FF8A00] w-3.5 h-3.5 mt-1 shrink-0 cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: STUDENT DETAILS */}
              {step === 3 && (
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[#FF8A00]" />
                    <label className="text-xs font-bold text-[#0A1D3F] uppercase tracking-wider">
                      Step 3: Student Details
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        aria-label="Admission fullName" value={studentDetails.fullName}
                        onChange={(e) => handleInputChange("fullName", e.target.value)}
                        placeholder="e.g. Rohan Sharma"
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        aria-label="Admission mobileNumber" maxLength={PHONE_MAX_LENGTH} value={studentDetails.mobileNumber}
                        onChange={(e) => handleInputChange("mobileNumber", e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        aria-label="Admission email" value={studentDetails.email}
                        onChange={(e) => handleInputChange("email", e.target.value)}
                        placeholder="student@example.com"
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        aria-label="Admission dob" value={studentDetails.dob}
                        onChange={(e) => handleInputChange("dob", e.target.value)}
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Current City
                      </label>
                      <input
                        type="text"
                        aria-label="Admission city" value={studentDetails.city}
                        onChange={(e) => handleInputChange("city", e.target.value)}
                        placeholder="e.g. Bangalore, Noida, Patna"
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Qualification
                      </label>
                      <SearchableSelect
                        options={qualifications.map((q) => (typeof q === "object" && q !== null ? q.label || q.name || q.id : String(q)))}
                        value={studentDetails.educationalQualification}
                        onChange={(value) => handleInputChange("educationalQualification", value)}
                        placeholder="Select qualification"
                        searchPlaceholder="Search qualification..."
                        ariaLabel="Qualification"
                        searchable={qualifications.length > 5}
                        triggerClassName="px-3.5 py-2.5 rounded-xl bg-white border-[#E6E8EC] hover:border-[#FF8A00] text-xs sm:text-sm font-normal"
                        valueClassName={studentDetails.educationalQualification ? "text-[#0A1D3F] font-medium text-xs sm:text-sm" : "text-slate-400 text-xs sm:text-sm"}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Passing Year
                      </label>
                      <input
                        type="text"
                        aria-label="Admission passingYear" value={studentDetails.passingYear}
                        onChange={(e) => handleInputChange("passingYear", e.target.value)}
                        placeholder="e.g. 2024 or 2025"
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#0A1D3F] mb-1">
                        Additional Questions or Notes (Optional)
                      </label>
                      <textarea
                        rows={2}
                        aria-label="Admission additionalInfo" value={studentDetails.additionalInfo}
                        onChange={(e) => handleInputChange("additionalInfo", e.target.value)}
                        placeholder="Ask regarding scholarships, hostel facilities, or syllabus..."
                        className="w-full text-xs sm:text-sm px-3.5 py-2 rounded-xl border border-[#E6E8EC] focus:border-[#FF8A00] focus:outline-none bg-white resize-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: SUMMARY & SUBMIT */}
              {step === 4 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#FF8A00]" />
                    <label className="text-xs font-bold text-[#0A1D3F] uppercase tracking-wider">
                      Step 4: Application Summary
                    </label>
                  </div>

                  <div className="bg-[#F7F8FA] border border-[#E6E8EC] rounded-2xl p-4 space-y-3">
                    <div>
                      <span className="text-[10px] font-bold text-[#FF8A00] uppercase tracking-wider">
                        Selected Partner College
                      </span>
                      <h4 className="text-sm sm:text-base font-extrabold text-[#0A1D3F]">
                        {selectedCollege?.name}
                      </h4>
                      <p className="text-xs text-[#667085]">
                        {selectedCollege?.location || selectedCollege?.city}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-[10px] font-bold text-[#FF8A00] uppercase tracking-wider">
                        Program & Course
                      </span>
                      <h4 className="text-xs sm:text-sm font-bold text-[#0A1D3F]">
                        {selectedCourse?.courseName}
                      </h4>
                      <p className="text-xs text-[#667085]">
                        {selectedCourse?.degreeType} • {selectedCourse?.duration} • Fee:{" "}
                        {selectedCourse?.fee === 0 ? "Free" : selectedCourse?.fee ? `₹${selectedCourse.fee.toLocaleString("en-IN")} / year` : "N/A"}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-[10px] font-bold text-[#FF8A00] uppercase tracking-wider">
                        Student Applicant
                      </span>
                      <div className="grid grid-cols-2 gap-2 text-xs text-[#0A1D3F] mt-1">
                        <div>
                          <span className="text-[#667085]">Name:</span> {studentDetails.fullName}
                        </div>
                        <div>
                          <span className="text-[#667085]">Phone:</span> {studentDetails.mobileNumber}
                        </div>
                        <div>
                          <span className="text-[#667085]">Email:</span> {studentDetails.email}
                        </div>
                        <div>
                          <span className="text-[#667085]">City:</span> {studentDetails.city || "Not specified"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {!user?.emailVerified && (
                    <RegistrationAccount
                      applicantName={studentDetails.fullName}
                      applicantEmail={studentDetails.email}
                    />
                  )}

                  <p className="text-[11px] text-[#667085] leading-relaxed">
                    By submitting, your enquiry will be registered with the institution's admission desk. A dedicated educational counselor will assist with document verification and seat booking.
                  </p>
                </div>
              )}

              {/* Navigation Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-[#E6E8EC] gap-3">
                {step > minStep ? (
                  <SecondaryButton size="sm" onClick={handlePrevStep} icon={ArrowLeft}>
                    Back
                  </SecondaryButton>
                ) : (
                  <div />
                )}

                {step < 4 ? (
                  <PrimaryButton
                    variant="orange"
                    size="sm"
                    onClick={handleNextStep}
                    icon={ArrowRight}
                  >
                    Continue
                  </PrimaryButton>
                ) : (
                  <PrimaryButton
                    variant="orange"
                    size="sm"
                    loading={submitting}
                    disabled={submitting || !user?.emailVerified}
                    onClick={handleSubmitApplication}
                    icon={CheckCircle2}
                  >
                    {user?.emailVerified ? "Submit Application" : "Verify account above to submit"}
                  </PrimaryButton>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
