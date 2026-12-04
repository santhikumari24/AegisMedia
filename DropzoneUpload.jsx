import React, { useRef, useState } from "react";
import { FileCheck2, UploadCloud } from "lucide-react";

export default function DropzoneUpload({
  accept = ".jpg,.jpeg,.png,.mp4,.mov",
  label = "Drop image or video here, or click to browse",
  hint = "Supported: JPG, JPEG, PNG, MP4, MOV",
  selectedFile,
  onSelectFile,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files) => {
    if (files && files[0]) {
      onSelectFile(files[0]);
    }
  };

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition ${
        dragging
          ? "border-sky-400 bg-sky-500/10"
          : "border-slate-700 hover:border-sky-400/60 bg-navy-950/60"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      {selectedFile ? (
        <div className="flex flex-col items-center gap-2">
          <FileCheck2 className="w-9 h-9 text-emerald-400" />
          <p className="text-sm font-semibold text-white">{selectedFile.name}</p>
          <p className="text-xs text-slate-400">
            {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB — Click or drop to replace
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <UploadCloud className="w-9 h-9 text-sky-400" />
          <p className="text-sm font-medium text-slate-200">{label}</p>
          <p className="text-xs text-slate-400">{hint}</p>
        </div>
      )}
    </div>
  );
}
