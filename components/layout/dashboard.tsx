"use client";

import { useState } from "react";
import { Link2, Upload, AudioLines } from "lucide-react";

import { Header } from "@/components/layout/header";
import {
  Sidebar,
  MobileSidebar,
  type SidebarView,
} from "@/components/layout/sidebar";

import { ReelInput } from "@/components/transcript/reel-input";
import { FileUpload } from "@/components/transcript/file-upload";
import { TranscriptEditor } from "@/components/transcript/transcript-editor";

import {
  TranscriptionLoading,
  type ProcessingStage,
} from "@/components/transcript/transcription-loading";

import {
  TranscriptionOptions,
  type TranscriptionLanguage,
  type TranscriptionModel,
} from "@/components/transcript/transcription-options";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const viewContent = {
  transcript: {
    title: "New Transcript",
    description: "Convert Instagram reels into text.",
  },
  history: {
    title: "Transcript History",
    description: "View and manage your previous transcripts.",
  },
  settings: {
    title: "Settings",
    description: "Customize your transcription preferences.",
  },
};

type InputMode = "url" | "file";

const inputOptions = [
  {
    id: "url",
    label: "Instagram URL",
    icon: Link2,
  },
  {
    id: "file",
    label: "Upload File",
    icon: Upload,
  },
] as const;

export function Dashboard() {
  const [activeView, setActiveView] =
    useState<SidebarView>("transcript");

  const [inputMode, setInputMode] =
    useState<InputMode>("url");

  const [reelUrl, setReelUrl] = useState("");

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const [language, setLanguage] =
    useState<TranscriptionLanguage>("auto");

  const [model, setModel] =
    useState<TranscriptionModel>("whisper-large-v3-turbo");

  const [transcript, setTranscript] = useState("");

  const [statusMessage, setStatusMessage] = useState("");

  const [processingStage, setProcessingStage] =
    useState<ProcessingStage | null>(null);

  const isProcessing = processingStage !== null;

  const currentView = viewContent[activeView];

  const isValidUrl =
    /^https:\/\/(?:www\.)?instagram\.com\/reels?\/[A-Za-z0-9_-]+\/?(?:\?[^#\s]*)?$/i.test(
      reelUrl.trim()
    );

  const canGenerate =
    inputMode === "url" ? isValidUrl : selectedFile !== null;

  const handleGenerate = () => {
    if (!canGenerate || isProcessing) return;

    setStatusMessage(
      "Input validated successfully. Transcription service is not connected yet."
    );
  };

  // Temporary sample for development testing
  const handleLoadSample = () => {
    setProcessingStage(null);

    setTranscript(
      "नमस्कार मित्रांनो! आज आपण आर्टिफिशियल इंटेलिजन्स आणि टेक्नॉलॉजीच्या जगात काय नवीन घडत आहे ते जाणून घेणार आहोत."
    );

    setStatusMessage(
      "Sample text loaded for UI testing. This is not a transcript generated from your media."
    );
  };

  // Temporary loading preview
  const handleLoadingPreview = () => {
    if (isProcessing) {
      setProcessingStage(null);
      setStatusMessage("");
      return;
    }

    setProcessingStage("transcribing");
    setStatusMessage("Loading state preview — development testing only.");
  };

  return (
    <div
      className="min-h-dvh bg-zinc-100 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50"
      style={{
        fontFamily: "var(--font-geist-sans), Arial, sans-serif",
      }}
    >
      <Header
        mobileNavigation={
          <MobileSidebar
            activeView={activeView}
            onViewChange={setActiveView}
          />
        }
      />

      <div className="flex">
        <Sidebar
          activeView={activeView}
          onViewChange={setActiveView}
        />

        <main className="min-w-0 flex-1 bg-zinc-100 p-4 dark:bg-zinc-950 sm:p-6 lg:p-10">

          <div className="mx-auto max-w-4xl space-y-6">

            {/* Page heading */}
            <div className="space-y-2">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {currentView.title}
              </h1>

              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {currentView.description}
              </p>
            </div>

            {activeView === "transcript" && (
              <>
                {/* Transcription input card */}
                <Card className="gap-0 rounded-2xl border border-zinc-300 bg-white py-0 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">

                  <CardContent className="space-y-6 p-4 sm:p-6">

                    <fieldset
                      disabled={isProcessing}
                      className="min-w-0 space-y-6 disabled:opacity-60"
                    >

                      {/* Input mode selector */}
                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-100 p-2 dark:border-zinc-700 dark:bg-zinc-950">

                        {inputOptions.map((option) => {
                          const isActive = inputMode === option.id;

                          return (
                            <Button
                              key={option.id}
                              type="button"
                              variant="ghost"
                              aria-pressed={isActive}
                              onClick={() => {
                                setInputMode(option.id);
                                setStatusMessage("");
                              }}
                              className={`flex h-auto min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-3 text-xs font-semibold transition-colors sm:text-sm ${
                                isActive
                                  ? "border-black bg-black text-white shadow-sm hover:bg-zinc-800 hover:text-white dark:border-white dark:bg-white dark:text-black dark:hover:bg-zinc-200 dark:hover:text-black"
                                  : "border-transparent bg-transparent text-zinc-600 hover:bg-zinc-200 hover:text-black dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                              }`}
                            >
                              <option.icon className="size-4 shrink-0" />

                              {option.label}
                            </Button>
                          );
                        })}

                      </div>

                      {/* Media input */}
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-950 sm:p-5">

                        {inputMode === "url" ? (
                          <ReelInput
                            value={reelUrl}
                            onChange={(value) => {
                              if (isProcessing) return;

                              setReelUrl(value);
                              setStatusMessage("");
                            }}
                          />
                        ) : (
                          <FileUpload
                            file={selectedFile}
                            onChange={(file) => {
                              if (isProcessing) return;

                              setSelectedFile(file);
                              setStatusMessage("");
                            }}
                          />
                        )}

                      </div>

                      <Separator />

                      {/* Transcription preferences */}
                      <TranscriptionOptions
                        language={language}
                        model={model}
                        onLanguageChange={(value) => {
                          if (isProcessing) return;

                          setLanguage(value);
                          setStatusMessage("");
                        }}
                        onModelChange={(value) => {
                          if (isProcessing) return;

                          setModel(value);
                          setStatusMessage("");
                        }}
                      />

                    </fieldset>

                    <Separator />

                    {/* Generate button */}
                    <Button
                      type="button"
                      disabled={!canGenerate || isProcessing}
                      onClick={handleGenerate}
                      className="h-12 w-full cursor-pointer gap-2 rounded-xl bg-black text-sm font-semibold text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                    >
                      <AudioLines
                        className={`size-5 ${
                          isProcessing
                            ? "animate-pulse motion-reduce:animate-none"
                            : ""
                        }`}
                      />

                      {isProcessing
                        ? "Processing..."
                        : "Generate Transcript"}
                    </Button>

                    {/* Status feedback */}
                    {statusMessage && (
                      <p
                        role="status"
                        className="rounded-lg border border-zinc-200 bg-zinc-100 p-3 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                      >
                        {statusMessage}
                      </p>
                    )}

                  </CardContent>
                </Card>

                {/* Development-only controls */}
                {process.env.NODE_ENV === "development" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                    <Button
                      variant="outline"
                      onClick={handleLoadSample}
                      disabled={isProcessing}
                      className="cursor-pointer"
                    >
                      Load Sample Transcript
                    </Button>

                    <Button
                      variant="outline"
                      onClick={handleLoadingPreview}
                      className="cursor-pointer"
                    >
                      {isProcessing
                        ? "Stop Loading Preview"
                        : "Preview Loading State"}
                    </Button>

                  </div>
                )}

                {/* Loading state or transcript editor */}
                {processingStage ? (
                  <TranscriptionLoading
                    stage={processingStage}
                  />
                ) : (
                  <TranscriptEditor
                    transcript={transcript}
                    onChange={setTranscript}
                  />
                )}
              </>
            )}

          </div>
        </main>
      </div>
    </div>
  );
}