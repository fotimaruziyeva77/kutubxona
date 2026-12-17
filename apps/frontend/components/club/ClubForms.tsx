"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

type Institution = { id: string; name: string };
type Student = { id: string; name: string; schoolClass: string | null; dob: string | null };

const SELECT_CLASS =
  "h-10 w-full rounded-md border border-line-strong bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";

/** Backend xabari (o'zbekcha, aniq sabab) bo'lsa — o'sha, aks holda umumiy matn. */
function apiMessage(error: unknown, fallback: string): string {
  const raw = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data
    ?.message;
  return (Array.isArray(raw) ? raw[0] : raw) || fallback;
}

/** Bugungi kunda 18 ga to'lmaganmi (sana noma'lum bo'lsa — ha, rozilik so'raladi). */
export function isMinor(dob: string | null, now = new Date()): boolean {
  if (!dob) return true;
  const adultAt = new Date(dob);
  adultAt.setFullYear(adultAt.getFullYear() + 18);
  return adultAt > now;
}

export function CreateClubModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (clubId: string) => void;
}) {
  const t = useTranslations("ClubPanel.create");
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("20");
  const [description, setDescription] = useState("");
  const [picked, setPicked] = useState("");

  const { data: schools = [], isLoading } = useQuery<Institution[]>({
    queryKey: ["institutions", "MAKTAB", "club-form"],
    queryFn: () =>
      apiClient
        .get("/school/institutions", { params: { type: "MAKTAB", limit: 500 } })
        .then((r) => r.data.data),
    enabled: open,
  });
  const schoolId = schools.length === 1 ? schools[0].id : picked;
  const goalNumber = Number(goal);
  const valid =
    name.trim().length >= 2 &&
    !!schoolId &&
    Number.isInteger(goalNumber) &&
    goalNumber >= 1 &&
    goalNumber <= 200;

  const create = useMutation({
    mutationFn: () =>
      apiClient
        .post("/club", {
          name: name.trim(),
          institutionId: schoolId,
          goal: goalNumber,
          description: description.trim() || undefined,
        })
        .then((r) => r.data as { id: string }),
    onSuccess: (club) => {
      toast.success(t("done"));
      qc.invalidateQueries({ queryKey: ["clubs"] });
      setName("");
      setDescription("");
      setGoal("20");
      onCreated(club.id);
    },
    onError: (e) => toast.error(apiMessage(e, t("error"))),
  });

  return (
    <Modal
      open={open}
      title={t("title")}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" form="club-create" isLoading={create.isPending} disabled={!valid}>
            {t("submit")}
          </Button>
        </>
      }
    >
      <form
        id="club-create"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !create.isPending) create.mutate();
        }}
      >
        <FormField id="club-name" label={t("name")} required>
          <Input
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("namePlaceholder")}
          />
        </FormField>
        {schools.length === 1 ? (
          <p className="text-sm text-slate-600">
            {t("school")}: <span className="font-medium text-slate-900">{schools[0].name}</span>
          </p>
        ) : !isLoading && schools.length === 0 ? (
          <p role="alert" className="text-sm text-red-700">{t("noSchool")}</p>
        ) : (
          <FormField id="club-school" label={t("school")} required>
            <select className={SELECT_CLASS} value={picked} onChange={(e) => setPicked(e.target.value)}>
              <option value="">{t("pickSchool")}</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </FormField>
        )}
        <FormField id="club-goal" label={t("goal")} hint={t("goalHint")} required>
          <Input type="number" min={1} max={200} value={goal} onChange={(e) => setGoal(e.target.value)} />
        </FormField>
        <FormField id="club-description" label={t("description")}>
          <textarea
            rows={3}
            maxLength={500}
            className="w-full rounded-md border border-line-strong px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </form>
    </Modal>
  );
}

export function AddMemberModal({
  open,
  onClose,
  clubId,
  institutionId,
}: {
  open: boolean;
  onClose: () => void;
  clubId: string;
  institutionId: string;
}) {
  const t = useTranslations("ClubPanel.addMember");
  const toast = useToast();
  const qc = useQueryClient();
  const [studentId, setStudentId] = useState("");
  const [parentPhone, setParentPhone] = useState("");

  const { data: students = [], isLoading, isError } = useQuery<Student[]>({
    queryKey: ["club-candidates", institutionId],
    queryFn: () =>
      apiClient
        .get(`/school/institutions/${institutionId}/students`, {
          params: { status: "ACTIVE", limit: 2000 },
        })
        .then((r) => r.data.data),
    enabled: open && !!institutionId,
  });
  const student = students.find((s) => s.id === studentId);
  const needsParent = !!student && isMinor(student.dob);
  const digits = parentPhone.replace(/\D/g, "").replace(/^998(?=\d{9}$)/, "");
  const valid = !!student && (!needsParent || digits.length === 9);

  const add = useMutation({
    mutationFn: () =>
      apiClient.post(`/club/${clubId}/members`, {
        userId: studentId,
        parentPhone: needsParent ? `+998${digits}` : undefined,
      }),
    onSuccess: () => {
      toast.success(needsParent ? t("donePending") : t("done"));
      qc.invalidateQueries({ queryKey: ["clubs"] });
      qc.invalidateQueries({ queryKey: ["club-monitoring"] });
      qc.invalidateQueries({ queryKey: ["club-goals"] });
      qc.invalidateQueries({ queryKey: ["club-pending"] });
      setStudentId("");
      setParentPhone("");
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e, t("error"))),
  });

  return (
    <Modal
      open={open}
      title={t("title")}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" form="club-add-member" isLoading={add.isPending} disabled={!valid}>
            {t("submit")}
          </Button>
        </>
      }
    >
      <form
        id="club-add-member"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !add.isPending) add.mutate();
        }}
      >
        {isError ? (
          <p role="alert" className="text-sm text-red-700">{t("loadError")}</p>
        ) : !isLoading && students.length === 0 ? (
          <p className="text-sm text-slate-600">{t("noStudents")}</p>
        ) : (
          <FormField id="club-student" label={t("student")} required>
            <select
              className={SELECT_CLASS}
              value={studentId}
              disabled={isLoading}
              onChange={(e) => setStudentId(e.target.value)}
            >
              <option value="">{t("pickStudent")}</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.schoolClass ? ` (${s.schoolClass})` : ""}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {needsParent && (
          <FormField id="club-parent-phone" label={t("parentPhone")} hint={t("parentHint")} required>
            <Input
              type="tel"
              inputMode="tel"
              value={parentPhone}
              onChange={(e) => setParentPhone(e.target.value)}
              placeholder="+998 90 123 45 67"
            />
          </FormField>
        )}
      </form>
    </Modal>
  );
}
