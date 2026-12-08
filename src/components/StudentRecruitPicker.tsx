import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search, Sparkles, UserPlus, X } from 'lucide-react';
import {
  STUDENT_ROSTER,
  StudentDefinition,
  getStudentById,
} from '../game/studentRegistry';
import { GlbModelStatus, SOLDIER_RECRUIT_COST, SoldierModelId } from '../game/types';

interface StudentRecruitPickerProps {
  selectedStudentId: string;
  selectedVariantId: SoldierModelId;
  glbModels: GlbModelStatus[];
  onSelectStudent: (student: StudentDefinition) => void;
  onSelectVariant: (variantId: SoldierModelId) => void;
  onRecruit: (modelId: SoldierModelId) => void;
}

export const StudentRecruitPicker: React.FC<StudentRecruitPickerProps> = ({
  selectedStudentId,
  selectedVariantId,
  glbModels,
  onSelectStudent,
  onSelectVariant,
  onRecruit,
}) => {
  const [rosterOpen, setRosterOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [multiOnly, setMultiOnly] = useState(false);

  const activeStudent = useMemo(
    () => getStudentById(selectedStudentId) ?? STUDENT_ROSTER[0]!,
    [selectedStudentId],
  );

  const activeVariant = useMemo(
    () =>
      activeStudent.variants.find((v) => v.id === selectedVariantId) ??
      activeStudent.variants[0]!,
    [activeStudent, selectedVariantId],
  );

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STUDENT_ROSTER.filter((s) => {
      if (multiOnly && s.variants.length <= 1) return false;
      if (!q) return true;
      if (s.name.toLowerCase().includes(q)) return true;
      return s.variants.some((v) => v.label.toLowerCase().includes(q));
    });
  }, [query, multiOnly]);

  const modelStatus = glbModels.find((m) => m.modelId === activeVariant.id);

  return (
    <div className="relative flex flex-col gap-1.5">
      {rosterOpen && (
        <div
          data-testid="student-roster-popover"
          className="absolute bottom-full right-0 mb-2 w-full sm:w-[26rem] bg-[#151b18] border border-[#3e4c44] rounded-md shadow-2xl p-3 z-30 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[#f5efe4]">
                Student Roster ({STUDENT_ROSTER.length} Students)
              </h4>
              <p className="text-[11px] text-[#98a39b]">
                Select a student, then choose a costume variant.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRosterOpen(false)}
              aria-label="Close student roster"
              className="p-1 rounded bg-[#1d2521] hover:bg-[#28332d] text-[#cfc6b6] border border-[#344039] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8f9b93] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search student or costume..."
                aria-label="Search students"
                className="w-full pl-8 pr-2.5 py-1.5 bg-[#101512] border border-[#323e37] rounded text-xs text-[#f4efe6] placeholder-[#78837b] focus:outline-none focus:border-[#d4a64a]"
              />
            </div>
            <button
              type="button"
              onClick={() => setMultiOnly((m) => !m)}
              className={`px-2 py-1.5 text-[11px] rounded border whitespace-nowrap cursor-pointer transition-colors ${
                multiOnly
                  ? 'bg-[#362c18] border-[#d4a64a] text-[#fde68a]'
                  : 'bg-[#1b221e] hover:bg-[#242e29] border-[#323e37] text-[#b7c0ba]'
              }`}
              title="Show only students with multiple costume variants"
            >
              Multi-Outfit
            </button>
          </div>

          {/* Unique Student List (1 entry per student) */}
          <div className="max-h-48 overflow-y-auto pr-1 grid grid-cols-2 gap-1">
            {filteredStudents.map((student) => {
              const isSelected = student.id === activeStudent.id;
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => onSelectStudent(student)}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2a3930] border-[#d4a64a] text-[#fff8eb]'
                      : 'bg-[#1a211d] hover:bg-[#222c26] border-[#2c3731] text-[#d7dfd9]'
                  }`}
                >
                  <span className="truncate font-medium">{student.name}</span>
                  {student.variants.length > 1 && (
                    <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-[#131815] text-[#e6c478] border border-[#38423b]">
                      {student.variants.length}
                    </span>
                  )}
                </button>
              );
            })}
            {filteredStudents.length === 0 && (
              <p className="col-span-2 py-4 text-center text-xs text-[#8f9b93]">
                No matching students found.
              </p>
            )}
          </div>

          {/* Costume Variants for Selected Student */}
          <div className="pt-2 border-t border-[#29332d] flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#e6c478] flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {activeStudent.name} · Costumes ({activeStudent.variants.length})
              </span>
              {modelStatus && (
                <span className="text-[10px] text-[#98a39b]">
                  {modelStatus.loaded
                    ? 'Ready'
                    : modelStatus.fallbackUsed
                      ? 'Fallback'
                      : 'Loading...'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
              {activeStudent.variants.map((variant) => {
                const isVarSelected = variant.id === activeVariant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => onSelectVariant(variant.id)}
                    className={`px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                      isVarSelected
                        ? 'bg-[#2a3f57] border-[#60a5fa] text-white font-medium'
                        : 'bg-[#1a211d] hover:bg-[#242e28] border-[#313d36] text-[#cfd7d1]'
                    }`}
                  >
                    {variant.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-[#b8af9e]">
          Barracks Recruit ({SOLDIER_RECRUIT_COST.wood}W {SOLDIER_RECRUIT_COST.iron}I{' '}
          {SOLDIER_RECRUIT_COST.gold}G)
        </span>
        <button
          type="button"
          onClick={() => setRosterOpen((o) => !o)}
          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1a221e] hover:bg-[#25302a] text-[#e6c478] border border-[#3a473f] rounded cursor-pointer"
        >
          Roster ({STUDENT_ROSTER.length})
          {rosterOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setRosterOpen((o) => !o)}
          title="Open Student Roster"
          className="px-2.5 py-1 text-xs font-medium bg-[#18201c] hover:bg-[#222c27] text-[#f5efe4] border border-[#3a473f] rounded cursor-pointer truncate max-w-[9.5rem]"
        >
          {activeStudent.name}
        </button>

        {activeStudent.variants.length > 1 ? (
          <select
            aria-label="Select costume variant"
            value={activeVariant.id}
            onChange={(e) => onSelectVariant(e.target.value)}
            className="px-2 py-1 text-xs bg-[#141917] text-[#e0f2fe] border border-[#3a473f] rounded focus:outline-none focus:border-[#d4a64a] cursor-pointer max-w-[10.5rem]"
          >
            {activeStudent.variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="px-2 py-1 text-[11px] bg-[#141917] text-[#9ca8a0] border border-[#2c3630] rounded">
            Original
          </span>
        )}

        <button
          type="button"
          onClick={() => onRecruit(activeVariant.id)}
          className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[#27384d] hover:bg-[#314660] text-[#e0f2fe] border border-[#456185] rounded cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Recruit
        </button>
      </div>
    </div>
  );
};
