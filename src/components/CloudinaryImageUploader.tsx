"use client";

import { useMemo, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, UploadCloud } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

type UploadSignatureResponse = {
  timestamp: number;
  signature: string;
  cloudName: string;
  apiKey: string;
  folder: string;
  allowedFormats: string;
  purpose: "product" | "shop-qr";
  error?: string;
};

type CloudinaryImageUploaderProps = {
  buttonLabel: string;
  onUploaded: (urls: string[]) => void;
  multiple?: boolean;
  className?: string;
  enableCamera?: boolean;
  purpose?: "product" | "shop-qr";
};

function uploadToCloudinary(file: File, signature: UploadSignatureResponse, onProgress: (percent: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("api_key", signature.apiKey);
    body.append("timestamp", String(signature.timestamp));
    body.append("signature", signature.signature);
    body.append("folder", signature.folder);
    body.append("allowed_formats", signature.allowedFormats);

    const request = new XMLHttpRequest();
    request.open("POST", `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`);
    request.responseType = "json";
    request.timeout = 120_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Network interrupted. Check your connection and retry the remaining images."));
    request.ontimeout = () => reject(new Error("Upload took too long. Check your connection and retry."));
    request.onload = () => {
      const result = request.response as { secure_url?: string; error?: { message?: string } } | null;
      if (request.status < 200 || request.status >= 300 || !result?.secure_url) {
        reject(new Error(result?.error?.message || "This image could not be uploaded. Try another supported image."));
        return;
      }
      resolve(result.secure_url);
    };
    request.send(body);
  });
}

export default function CloudinaryImageUploader({
  buttonLabel,
  onUploaded,
  multiple = true,
  className = "btn-ghost",
  enableCamera = false,
  purpose = "product",
}: CloudinaryImageUploaderProps) {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<Array<{ name: string; url: string }>>([]);
  const [unpreviewable, setUnpreviewable] = useState<Set<string>>(() => new Set());
  const [progressText, setProgressText] = useState("");

  const previewUrls = useMemo(() => selectedFiles.map((file) => file.url), [selectedFiles]);

  const clearPreviews = () => {
    selectedFiles.forEach((file) => URL.revokeObjectURL(file.url));
    setSelectedFiles([]);
  };

  const [retryFiles, setRetryFiles] = useState<File[]>([]);
  const startUpload = async (files: FileList | File[] | null) => {
    if (!files?.length) return;

    if (uploading) return;
    const uploadFiles = multiple ? Array.from(files) : Array.from(files).slice(0, 1);
    const invalidFile = uploadFiles.find((file) => !file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name));
    if (invalidFile) {
      setError("Choose a JPG, PNG, WebP, AVIF, HEIC or HEIF image.");
      return;
    }

    setUploading(true);
    setError("");
    setProgressText("");
    clearPreviews();
    const nextPreviews = uploadFiles.map((file) => ({ name: file.name, url: URL.createObjectURL(file) }));
    setSelectedFiles(nextPreviews);
    setUnpreviewable(new Set());
    setRetryFiles(uploadFiles);
    const uploadedUrls: string[] = [];

    try {
      const signatureResponse = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose }),
      });
      const signatureData = (await signatureResponse.json()) as UploadSignatureResponse;

      if (!signatureResponse.ok) {
        setError(signatureData.error || t("image_upload_failed"));
        return;
      }


      const results: Array<string | null> = Array(uploadFiles.length).fill(null);
      const failures: Array<{ file: File; message: string }> = [];
      let nextIndex = 0;
      const worker = async () => {
        while (nextIndex < uploadFiles.length) {
          const index = nextIndex++;
          try {
            results[index] = await uploadToCloudinary(uploadFiles[index], signatureData, (percent) => {
              setProgressText(`${index + 1}/${uploadFiles.length} · ${percent}%`);
            });
          } catch (caught) {
            failures.push({ file: uploadFiles[index], message: caught instanceof Error ? caught.message : t("image_upload_failed") });
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, uploadFiles.length) }, () => worker()));
      uploadedUrls.push(...results.filter((url): url is string => Boolean(url)));
      setRetryFiles(failures.map(({ file }) => file));
      if (failures.length) {
        setError(`${uploadedUrls.length} uploaded; ${failures.length} need retry. ${failures[0].message}`);
      }


      if (inputRef.current) {
        inputRef.current.value = "";
      }
      if (cameraInputRef.current) {
        cameraInputRef.current.value = "";
      }
      window.setTimeout(() => {
        nextPreviews.forEach((file) => URL.revokeObjectURL(file.url));
        setSelectedFiles([]);
      }, 800);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("image_upload_failed"));
    } finally {
      if (uploadedUrls.length) onUploaded(uploadedUrls);
      setUploading(false);
      setProgressText("");
    }
  };

  return (
    <div className="space-y-3">
      {error && retryFiles.length > 0 && <button type="button" disabled={uploading} className="btn-ghost" onClick={() => void startUpload(retryFiles)}>Retry remaining photos ({retryFiles.length})</button>}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(event) => void startUpload(event.target.files)}
      />
      {enableCamera ? (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => void startUpload(event.target.files)}
        />
      ) : null}
      <div
        role="group"
        onDragEnter={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          void startUpload(event.dataTransfer.files);
        }}
        className={`rounded-[8px] border border-dashed p-4 transition-colors ${
          dragActive ? "border-fb-pink bg-fb-pink-bg" : "border-border-light bg-[var(--bg-surface)]"
        } ${uploading ? "pointer-events-none opacity-80" : "cursor-pointer"}`}
        aria-label={`${buttonLabel} upload area`}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-fb-pink shadow-[var(--shadow-sm)]">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            </div>
            <div>
              <div className="text-[14px] font-semibold text-text-primary">
                {uploading ? t("uploading_images") : buttonLabel}
              </div>
              <div className="mt-1 text-[12px] text-text-muted">
                {uploading ? progressText : multiple ? "Add multiple photos" : "Add one photo"}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                inputRef.current?.click();
              }}
              disabled={uploading}
              className={`${className} inline-flex items-center gap-2`}
            >
              <UploadCloud className="h-4 w-4" />
              {uploading ? progressText || t("uploading_images") : t("upload_product_images")}
            </button>
            {enableCamera ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  cameraInputRef.current?.click();
                }}
                disabled={uploading}
                className="btn-ghost inline-flex items-center gap-2"
              >
                <Camera className="h-4 w-4" />
                {t("take_photo")}
              </button>
            ) : null}
          </div>
        </div>
        {previewUrls.length ? (
          <div className="mt-4 grid grid-cols-4 gap-2 md:grid-cols-6">
            {selectedFiles.map((file) => (
              <div key={file.url} className="relative aspect-[3/4] overflow-hidden rounded-[6px] bg-white">
                {unpreviewable.has(file.url) ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center text-text-muted">
                    <ImagePlus className="h-5 w-5" />
                    <span className="line-clamp-3 break-all text-[10px]">{file.name}</span>
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element -- Object URLs are local upload previews, not remote product media. */
                  <img src={file.url} alt={file.name} onError={() => setUnpreviewable((current) => new Set(current).add(file.url))} className="h-full w-full object-cover" />
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {error ? <p className="text-[12px] text-fb-pink">{error}</p> : null}
    </div>
  );
}
