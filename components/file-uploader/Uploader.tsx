"use client";

import { useCallback, useEffect, useState } from "react";
import { FileRejection, useDropzone } from "react-dropzone";
import { Card, CardContent } from "../ui/card";
import { cn } from "@/lib/utils";
import {
  RenderEmptyState,
  RenderErrorState,
  RenderUploadedState,
  RenderUploadingState,
} from "./RenderState";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import { useConstructUrl } from "@/hooks/use-construct-url";

interface UploaderState {
  id: string | null;
  file: File | null;
  uploading: boolean;
  progress: number;
  key?: string;
  isDeleting: boolean;
  error: boolean;
  objectUrl?: string;
  fileType: "image" | "video";
}

interface iAppProps {
  value?: string;
  onChange?: (value: string) => void;
  fileTypeAccepted: "image" | "video";
  deferRemoteDelete?: boolean;
}

export function Uploader({
  onChange,
  value,
  fileTypeAccepted,
  deferRemoteDelete = false,
}: iAppProps) {
  const [initialSavedKey] = useState<string | undefined>(() => value || undefined);
  const constructedUrl = useConstructUrl(value || "");

  const [fileState, setFileState] = useState<UploaderState>({
    error: false,
    file: null,
    id: null,
    uploading: false,
    progress: 0,
    isDeleting: false,
    fileType: fileTypeAccepted,
    key: value || undefined,
    objectUrl: value ? constructedUrl : undefined,
  });

  const revokeIfBlobUrl = (url?: string) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  };

  const uploadFile = useCallback(
    async (file: File, previewBlobUrl: string) => {
      setFileState((prev) => ({
        ...prev,
        uploading: true,
        progress: 0,
        error: false,
      }));

      try {
        const presignedResponse = await fetch("/api/s3/upload", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fileName: file.name,
            contentType: file.type,
            size: file.size,
            isImage: fileTypeAccepted === "image",
          }),
        });

        if (!presignedResponse.ok) {
          const errJson = await presignedResponse.json().catch(() => null);
          toast.error(errJson?.error || "Failed to get presigned URL");
          revokeIfBlobUrl(previewBlobUrl);
          setFileState((prev) => ({
            ...prev,
            file: null,
            objectUrl: undefined,
            uploading: false,
            progress: 0,
            error: true,
          }));
          return;
        }

        const { presignedUrl, key } = await presignedResponse.json();

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const percentageCompleted = (event.loaded / event.total) * 100;
              setFileState((prev) => ({
                ...prev,
                progress: Math.round(percentageCompleted),
              }));
            }
          };

          xhr.onload = () => {
            if (xhr.status === 200 || xhr.status === 204) {
              setFileState((prev) => ({
                ...prev,
                progress: 100,
                uploading: false,
                key: key,
                error: false,
              }));

              onChange?.(key);
              toast.success("File uploaded successfully");
              resolve();
            } else {
              reject(new Error("Upload failed"));
            }
          };

          xhr.onerror = () => {
            reject(new Error("Upload failed"));
          };

          xhr.open("PUT", presignedUrl);
          xhr.setRequestHeader("Content-Type", file.type);
          xhr.send(file);
        });
      } catch {
        toast.error("Something went wrong while uploading");
        revokeIfBlobUrl(previewBlobUrl);
        setFileState((prev) => ({
          ...prev,
          file: null,
          objectUrl: undefined,
          progress: 0,
          error: true,
          uploading: false,
        }));
      }
    },
    [fileTypeAccepted, onChange]
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        const file = acceptedFiles[0];

        revokeIfBlobUrl(fileState.objectUrl);
        const blobUrl = URL.createObjectURL(file);

        setFileState({
          file: file,
          uploading: true,
          progress: 0,
          objectUrl: blobUrl,
          error: false,
          id: uuidv4(),
          isDeleting: false,
          fileType: fileTypeAccepted,
        });

        uploadFile(file, blobUrl);
      }
    },
    [fileState.objectUrl, uploadFile, fileTypeAccepted]
  );

  async function handleRemoveFile() {
    if (fileState.isDeleting || !fileState.objectUrl) return;

    const shouldSkipRemoteDelete =
      deferRemoteDelete &&
      !!initialSavedKey &&
      fileState.key === initialSavedKey;

    if (shouldSkipRemoteDelete) {
      revokeIfBlobUrl(fileState.objectUrl);
      onChange?.("");
      setFileState({
        file: null,
        uploading: false,
        progress: 0,
        objectUrl: undefined,
        key: undefined,
        error: false,
        fileType: fileTypeAccepted,
        id: null,
        isDeleting: false,
      });
      toast.info("File removed from form. Save changes to apply.");
      return;
    }

    try {
      setFileState((prev) => ({
        ...prev,
        isDeleting: true,
      }));

      if (fileState.key) {
        const response = await fetch("/api/s3/delete", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            key: fileState.key,
          }),
        });

        if (!response.ok) {
          toast.error("Failed to remove file from storage");
          setFileState((prev) => ({
            ...prev,
            isDeleting: false,
            error: false,
          }));
          return;
        }
      }

      revokeIfBlobUrl(fileState.objectUrl);
      onChange?.("");

      setFileState({
        file: null,
        uploading: false,
        progress: 0,
        objectUrl: undefined,
        key: undefined,
        error: false,
        fileType: fileTypeAccepted,
        id: null,
        isDeleting: false,
      });

      toast.success("File removed successfully");
    } catch {
      toast.error("Error removing file. Please try again.");

      setFileState((prev) => ({
        ...prev,
        isDeleting: false,
        error: false,
      }));
    }
  }

  function rejectedFiles(fileRejection: FileRejection[]) {
    if (fileRejection.length) {
      const tooManyFiles = fileRejection.find(
        (rejection) => rejection.errors[0]?.code === "too-many-files"
      );
      const fileSizeTooBig = fileRejection.find(
        (rejection) => rejection.errors[0]?.code === "file-too-large"
      );
      const invalidType = fileRejection.find(
        (rejection) => rejection.errors[0]?.code === "file-invalid-type"
      );

      if (fileSizeTooBig) {
        toast.error("File size exceeds the allowed limit");
      }
      if (tooManyFiles) {
        toast.error("Too many files selected, max is 1");
      }
      if (invalidType) {
        toast.error(`Please select a valid ${fileTypeAccepted} file`);
      }
    }
  }

  useEffect(() => {
    return () => {
      revokeIfBlobUrl(fileState.objectUrl);
    };
  }, [fileState.objectUrl]);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept:
      fileTypeAccepted === "video" ? { "video/*": [] } : { "image/*": [] },
    maxFiles: 1,
    multiple: false,
    maxSize:
      fileTypeAccepted === "image" ? 5 * 1024 * 1024 : 5000 * 1024 * 1024,
    onDropRejected: rejectedFiles,
    disabled: fileState.uploading || !!fileState.objectUrl,
  });

  function renderContent() {
    if (fileState.uploading && fileState.file) {
      return (
        <RenderUploadingState
          file={fileState.file}
          progress={fileState.progress}
        />
      );
    }

    if (fileState.error) {
      return (
        <RenderErrorState
          onRetry={() => {
            setFileState((prev) => ({ ...prev, error: false }));
            open();
          }}
        />
      );
    }

    if (fileState.objectUrl) {
      return (
        <RenderUploadedState
          handleRemoveFile={handleRemoveFile}
          isDeleting={fileState.isDeleting}
          previewUrl={fileState.objectUrl}
          fileType={fileState.fileType}
        />
      );
    }

    return <RenderEmptyState isDragActive={isDragActive} />;
  }

  return (
    <Card
      {...getRootProps()}
      className={cn(
        "relative border-2 border-dashed transition-colors duration-200 ease-in-out w-full h-64",
        isDragActive
          ? "border-primary bg-primary/10 border-solid"
          : "border-border hover:border-primary"
      )}
    >
      <CardContent className="flex items-center justify-center h-full w-full p-4">
        <input {...getInputProps()} />
        {renderContent()}
      </CardContent>
    </Card>
  );
}
