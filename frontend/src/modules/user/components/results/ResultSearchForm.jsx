import React, { useState, useEffect } from "react";
import { Search, Calendar, User, Hash, AlertCircle, Building2, BookOpen } from "lucide-react";
import { PrimaryButton } from "../common/PrimaryButton";
import { SearchableSelect } from "../common/SearchableSelect";

/**
 * ResultSearchForm
 * Configuration-driven dynamic form engine.
 * Renders appropriate fields dynamically based on the selected board schema.
 */
export const ResultSearchForm = ({
  boardConfig,
  resultType = "school",
  initialValues = {},
  onSubmit,
  loading = false,
  disabled = false,
  onChangeBoard
}) => {
  const [formData, setFormData] = useState({});
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Initialize form data when boardConfig changes, merging defaults with any existing values
  useEffect(() => {
    if (!boardConfig || !boardConfig.fields) return;

    const initial = {};
    boardConfig.fields.forEach((field) => {
      if (initialValues[field.id] !== undefined) {
        initial[field.id] = initialValues[field.id];
      } else if (field.defaultValue !== undefined) {
        initial[field.id] = field.defaultValue;
      } else {
        initial[field.id] = "";
      }
    });

    setFormData(initial);
    setErrors({});
    setTouched({});
  }, [boardConfig]);

  if (!boardConfig) return null;

  const handleChange = (fieldId, value) => {
    setFormData((prev) => ({ ...prev, [fieldId]: value }));

    // Clear error on change if field had one
    if (errors[fieldId]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  const handleBlur = (fieldId) => {
    setTouched((prev) => ({ ...prev, [fieldId]: true }));
    validateField(fieldId, formData[fieldId]);
  };

  const validateField = (fieldId, val) => {
    const field = boardConfig.fields.find((f) => f.id === fieldId);
    if (!field) return true;

    const strVal = (val || "").toString().trim();

    if (field.required && !strVal) {
      setErrors((prev) => ({ ...prev, [fieldId]: `${field.label} is required.` }));
      return false;
    }

    if (field.validation) {
      const { pattern, minLength, message } = field.validation;
      if (minLength && strVal.length < minLength) {
        setErrors((prev) => ({
          ...prev,
          [fieldId]: message || `Must be at least ${minLength} characters.`
        }));
        return false;
      }
      if (pattern && !new RegExp(pattern).test(strVal)) {
        setErrors((prev) => ({
          ...prev,
          [fieldId]: message || `Invalid format for ${field.label}.`
        }));
        return false;
      }
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
    return true;
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // Mark all as touched & validate
    let hasError = false;
    const newErrors = {};

    boardConfig.fields.forEach((field) => {
      const val = (formData[field.id] || "").toString().trim();
      if (field.required && !val) {
        newErrors[field.id] = `${field.label} is required.`;
        hasError = true;
      } else if (field.validation) {
        const { pattern, minLength, message } = field.validation;
        if (minLength && val.length < minLength) {
          newErrors[field.id] = message || `Must be at least ${minLength} characters.`;
          hasError = true;
        } else if (pattern && !new RegExp(pattern).test(val)) {
          newErrors[field.id] = message || `Invalid format for ${field.label}.`;
          hasError = true;
        }
      }
    });

    setErrors(newErrors);
    setTouched(
      boardConfig.fields.reduce((acc, f) => ({ ...acc, [f.id]: true }), {})
    );

    if (hasError) return;

    // Submit with all search parameters
    onSubmit({
      type: resultType,
      boardId: boardConfig.id,
      boardName: boardConfig.fullName || boardConfig.name,
      ...formData
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs space-y-3">
      {/* Selected Board Compact Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-[#0A1D3F] text-[#FF8A00] font-black text-xs shrink-0">
            {boardConfig.code || "BD"}
          </span>
          <h3 className="text-xs sm:text-sm font-bold text-[#0A1D3F] truncate">
            {boardConfig.fullName || boardConfig.name}
          </h3>
        </div>

        {onChangeBoard && (
          <button
            type="button"
            onClick={onChangeBoard}
            className="text-[11px] font-bold text-slate-600 hover:text-[#FF8A00] border border-slate-200/90 hover:border-[#FF8A00] px-2 py-0.5 rounded-md transition-colors shrink-0 cursor-pointer"
          >
            Change
          </button>
        )}
      </div>

      {/* Dynamic Form based on Board Configuration */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {boardConfig.fields.map((field) => {
            const fieldError = touched[field.id] && errors[field.id];
            const isSpanFull = field.gridSpan === "full";

            return (
              <div
                key={field.id}
                className={isSpanFull ? "sm:col-span-2 space-y-1" : "space-y-1"}
              >
                <label
                  htmlFor={field.id}
                  className="block text-xs font-semibold text-slate-700"
                >
                  {field.label}
                  {field.required && <span className="text-red-500 ml-0.5">*</span>}
                </label>

                {/* Field Input Rendering */}
                {field.type === "select" ? (
                  <div className="relative">
                    <SearchableSelect
                      ariaLabel={field.label}
                      value={formData[field.id] ?? ""}
                      onChange={(val) => {
                        handleChange(field.id, val);
                        handleBlur(field.id);
                      }}
                      options={field.options?.filter((opt) => opt.value !== "") || []}
                      placeholder={field.options?.[0]?.label || "Select an option"}
                      searchPlaceholder="Search examination..."
                      searchable={(field.options?.length || 0) > 4}
                      forceOpenDirection="auto"
                      disabled={disabled}
                      error={fieldError ? fieldError : undefined}
                      triggerClassName={`h-9 px-3 bg-slate-50/70 border rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:bg-white transition-all ${
                        fieldError
                          ? "border-red-400 focus:ring-red-200 bg-red-50/20"
                          : "border-slate-200/90 focus:ring-slate-200 focus:border-slate-400"
                      }`}
                    />
                    {/* Underlying select to preserve exact browser testing and accessibility contracts */}
                    <select
                      id={field.id}
                      aria-label={field.label}
                      value={formData[field.id] ?? ""}
                      onChange={(e) => {
                        handleChange(field.id, e.target.value);
                        handleBlur(field.id);
                      }}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="sr-only"
                      style={{
                        position: "absolute",
                        width: "1px",
                        height: "1px",
                        padding: 0,
                        margin: "-1px",
                        overflow: "hidden",
                        clip: "rect(0, 0, 0, 0)",
                        whiteSpace: "nowrap",
                        border: 0,
                      }}
                    >
                      {field.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : field.type === "date" ? (
                  <div className="relative">
                    <input
                      maxLength={field.maxLength || 120}
                      id={field.id}
                      type="date"
                      disabled={disabled}
                      value={formData[field.id] ?? ""}
                      onChange={(e) => handleChange(field.id, e.target.value)}
                      onBlur={() => handleBlur(field.id)}
                      className={`w-full h-9 px-3 bg-slate-50/70 border rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:bg-white transition-all disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${
                        fieldError
                          ? "border-red-400 focus:ring-red-200 bg-red-50/20"
                          : "border-slate-200/90 focus:ring-slate-200 focus:border-slate-400"
                      }`}
                    />
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      maxLength={field.maxLength || 120}
                      id={field.id}
                      type={field.type || "text"}
                      disabled={disabled}
                      placeholder={field.placeholder || ""}
                      value={formData[field.id] ?? ""}
                      onChange={(e) => handleChange(field.id, e.target.value)}
                      onBlur={() => handleBlur(field.id)}
                      className={`w-full h-9 px-3 bg-slate-50/70 border rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:bg-white transition-all disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${
                        field.id.toLowerCase().includes("roll") ? "font-mono font-bold" : ""
                      } ${
                        fieldError
                          ? "border-red-400 focus:ring-red-200 bg-red-50/20"
                          : "border-slate-200/90 focus:ring-slate-200 focus:border-slate-400"
                      }`}
                    />
                  </div>
                )}

                {/* Validation Error Text */}
                {fieldError && (
                  <div className="flex items-center gap-1 text-[11px] font-medium text-red-600 pt-0.5">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{fieldError}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Form Submission CTA */}
        <div className="pt-2">
          <PrimaryButton
            type="submit"
            variant="navy"
            size="md"
            fullWidth
            loading={loading}
            disabled={disabled || loading}
            icon={Search}
          >
            Check Result
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
};
