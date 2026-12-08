import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { sanitizeExternalUrl } from "@/lib/security";

export default function Form() {
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const redirectUrl = searchParams.get('formLink');

    if (redirectUrl) {
      const safeUrl = sanitizeExternalUrl(decodeURIComponent(redirectUrl));

      if (safeUrl) {
        setForm(safeUrl);
        return;
      }
    }

    navigate('/');
  }, [searchParams, navigate]);

  return (
    <div className="w-full h-screen">
      <iframe
        src={form}
        className="w-full h-full border-0"
        title="Google Form"
      />
    </div>
  );
}