import { useCallback, useEffect, useId, useRef, useState } from "react";
import { closeDialogWithTransition } from "../lib/gsapSetup";
import { RemoteInfoResponse } from "../types/remote";
import { CheckIcon, CopyIcon, ResetIcon, WifiIcon } from "./Icons";

interface RemotePairDialogProps {
  open: boolean;
  onClose: () => void;
  remoteInfo: RemoteInfoResponse | null;
  remoteCount: number;
  hostWsConnected: boolean;
  selectedIp: string | null;
  isLoading: boolean;
  errorMsg: string | null;
  onSelectIp: (ip: string) => void;
  onRefresh: () => void;
  onRegeneratePin: () => void;
}

function legacyCopyText(text: string): boolean {
  const prevFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0;pointer-events:none;";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    prevFocus?.focus({ preventScroll: true });
  }
}

export function RemotePairDialog({
  open,
  onClose,
  remoteInfo,
  remoteCount,
  hostWsConnected,
  selectedIp,
  isLoading,
  errorMsg,
  onSelectIp,
  onRefresh,
  onRegeneratePin,
}: RemotePairDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const urlCodeId = useId();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.removeAttribute("data-closing");
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleDismiss = useCallback(async () => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      await closeDialogWithTransition(dialog);
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (dialog.open) pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (dialog.open && pressedOutside && isOutside(e)) {
        void handleDismiss();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [handleDismiss]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyUrl() {
    const urlText = remoteInfo?.remoteUrl;
    if (!urlText) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlText);
        ok = true;
      } else {
        ok = legacyCopyText(urlText);
      }
    } catch {
      ok = legacyCopyText(urlText);
    }
    setCopyState(ok ? "copied" : "failed");
    copyTimerRef.current = window.setTimeout(() => setCopyState("idle"), 2000);
  }

  const lanIps = remoteInfo?.lanIps ?? [];
  const activeUrl = remoteInfo?.remoteUrl ?? "";

  return (
    <dialog
      ref={dialogRef}
      className="remote-pair-dialog"
      closedby="any"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        void handleDismiss();
      }}
      onClose={() => onClose()}
    >
      <div className="remote-dialog-header">
        <div className="remote-dialog-title-wrap">
          <span className="remote-dialog-badge-icon" aria-hidden="true">
            <WifiIcon />
          </span>
          <div>
            <h1 id={titleId} className="remote-dialog-title">
              Wi-Fi Presenter Remote
            </h1>
            <p className="remote-dialog-subtitle">
              Control every playback step, preset, spotlight &amp; edit live from your phone
            </p>
          </div>
        </div>
        <button type="button" className="btn-compact" onClick={() => void handleDismiss()}>
          Close
        </button>
      </div>

      <div className="remote-status-strip">
        <span
          className={`remote-conn-pill tabular ${
            remoteCount > 0 ? "remote-conn-pill--paired" : ""
          }`}
        >
          <span className="remote-conn-dot" aria-hidden="true" />
          {remoteCount > 0
            ? `${remoteCount} ${remoteCount === 1 ? "phone paired" : "phones paired"}`
            : hostWsConnected
              ? "Waiting for phone on same Wi-Fi"
              : "Connecting local relay…"}
        </span>
        <button
          type="button"
          className="btn-compact"
          onClick={onRefresh}
          disabled={isLoading}
          title="Refresh Wi-Fi network interfaces"
        >
          <ResetIcon />
          <span>Refresh IP</span>
        </button>
      </div>

      {errorMsg ? <p className="popover-error">{errorMsg}</p> : null}

      {remoteInfo?.trusted && remoteInfo.qrSvg ? (
        <div className="remote-pair-body">
          <div className="remote-qr-frame">
            <div
              className="remote-qr-svg"
              // SVG generated locally by pure-Python backend/qr.py
              dangerouslySetInnerHTML={{ __html: remoteInfo.qrSvg }}
            />
            <span className="remote-qr-caption">Scan with phone camera to pair instantly</span>
          </div>

          <div className="remote-details-col">
            <div className="remote-pin-card">
              <span className="remote-field-label">4-Digit Session PIN</span>
              <div className="remote-pin-row">
                <strong className="remote-pin-digits tabular" translate="no">
                  {remoteInfo.pin}
                </strong>
                <button
                  type="button"
                  className="btn-compact"
                  onClick={onRegeneratePin}
                  disabled={isLoading}
                >
                  New PIN
                </button>
              </div>
            </div>

            <div className="remote-url-card">
              <span className="remote-field-label">Or open this address on your phone</span>
              <div className="remote-url-copy-row">
                <code id={urlCodeId} className="remote-url-code tabular">
                  {activeUrl}
                </code>
                <span className="copy-wrap">
                  <button
                    type="button"
                    className="btn-compact remote-copy-btn"
                    onClick={() => void handleCopyUrl()}
                    aria-label="Copy Wi-Fi remote URL"
                    data-copied={copyState === "copied" ? "" : undefined}
                  >
                    {copyState === "copied" ? <CheckIcon /> : <CopyIcon />}
                    <span>{copyState === "copied" ? "Copied" : "Copy"}</span>
                  </button>
                  <span className="copy-status-sr visually-hidden" role="status">
                    {copyState === "copied"
                      ? "Copied"
                      : copyState === "failed"
                        ? "Copy failed"
                        : ""}
                  </span>
                </span>
              </div>
            </div>

            {lanIps.length > 1 ? (
              <div className="remote-ip-picker">
                <span className="remote-field-label">Network Adapter IP</span>
                <div className="remote-ip-chips" role="group" aria-label="Select LAN IP address">
                  {lanIps.map((ip) => (
                    <button
                      key={ip}
                      type="button"
                      className={`remote-ip-chip tabular${
                        ip === (selectedIp ?? remoteInfo.selectedIp) ? " is-active" : ""
                      }`}
                      onClick={() => onSelectIp(ip)}
                    >
                      {ip}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <p className="remote-help-note">
              Keep both devices on the same Wi-Fi or hotspot. If your phone cannot reach the URL,
              allow Python on Private networks in Windows Defender Firewall.
            </p>
          </div>
        </div>
      ) : (
        <p className="empty-ds-note">
          Open GridSpan on the presenter laptop (<code>http://127.0.0.1:8000</code>) to view the
          pairing QR code and 4-digit PIN.
        </p>
      )}
    </dialog>
  );
}
