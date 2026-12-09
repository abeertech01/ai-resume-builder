"use client";

import { ResumeValues } from "@/lib/validation";
import { useState } from "react";
import { readLocalResume } from "@/lib/localResume";
import useIsClient from "@/hooks/useIsClient";
import useLocalAutoSaveResume from "./useLocalAutoSaveResume";
import ResumeEditorForm from "./ResumeEditorForm";

export default function AnonymousResumeEditor() {
  // localStorage doesn't exist on the server, so reading it during the first
  // render would produce a hydration mismatch once the browser's real value
  // differs from the server's blank one. Render nothing until we're in the
  // browser, then mount the editor with the stored resume already loaded.
  //
  // Mounting the editor only once the data is there also matters for
  // ResumeEditorForm: the react-hook-form instances inside its step forms
  // read their `defaultValues` once, at their own mount, so mounting them
  // early with a blank resume would lock their fields in as empty.
  const isClient = useIsClient();

  if (!isClient) return null;

  return <LocalResumeEditor />;
}

function LocalResumeEditor() {
  const [resumeData, setResumeData] = useState<ResumeValues>(
    () => readLocalResume() ?? {},
  );

  const { isSaving, hasUnsavedChanges } = useLocalAutoSaveResume(resumeData);

  return (
    <ResumeEditorForm
      resumeData={resumeData}
      setResumeData={setResumeData}
      isSaving={isSaving}
      hasUnsavedChanges={hasUnsavedChanges}
      isAnonymous
    />
  );
}
