import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ShieldX } from "lucide-react";
import { Credential, Dashboard } from "@pocket/shared";
import { act, api, useMe } from "./api";
import { Loading, Empty, Button, date } from "./ui";
export default function Verify() {
  const { credentialId: id } = useParams(),
    nav = useNavigate(),
    [value, set] = useState(id || ""),
    u = useMe().data;
  const {
    data: c,
    error,
    isLoading,
  } = useQuery({
    queryKey: ["verification", id],
    enabled: !!id,
    staleTime: 0,
    queryFn: () =>
      api<Credential & { simulated: boolean }>(
        "/verify/" + encodeURIComponent(id!),
      ),
  });
  const owner = useQuery({
    queryKey: ["dashboard", u?.id],
    enabled: !!u,
    queryFn: () => api<Dashboard>("/dashboard"),
  }).data?.certificates.some((x) => x.credential === c?.credential);
  const url = window.location.origin + "/verify/" + c?.credential;
  function go(v: string) {
    const code = v.split("/").pop()?.trim().toUpperCase();
    if (code) {
      set(code);
      nav("/verify/" + encodeURIComponent(code));
    }
  }
  async function scan(f: File) {
    const { default: jsQR } = await import("jsqr"),
      img = await createImageBitmap(f);
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1800 / Math.max(img.width, img.height), 1);
    canvas.width = img.width * ratio;
    canvas.height = img.height * ratio;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = jsQR(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    );
    if (!data) throw Error("No readable QR code found");
    go(data.data);
  }
  return (
    <section className="wrap stack narrow">
      <h1>Verify a certificate</h1>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
      >
        <label>
          Credential ID
          <input
            required
            maxLength={80}
            value={value}
            onChange={(e) => set(e.target.value)}
            placeholder="PIZ-YYYY-WD-…"
          />
        </label>
        <Button>Verify certificate</Button>
        <details>
          <summary>Scan a QR code</summary>
          <label>
            Take or upload a QR photo
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void act(() => scan(f), "");
              }}
            />
          </label>
        </details>
      </form>
      {error && <Empty>Verification unavailable. Please try again.</Empty>}
      {isLoading && <Loading />}
      {c && (
        <div className="card stack">
          {c.status === "VERIFIED" ? (
            <BadgeCheck size={40} color="#10b981" />
          ) : (
            <ShieldX size={40} color="#e45367" />
          )}
          <h2>{c.status}</h2>
          {c.simulated && (
            <strong>Local simulation · No credential value</strong>
          )}
          {c.status !== "INVALID" && (
            <>
              <h3>{c.title}</h3>
              <b>{c.name || "Name withheld by student"}</b>
              <p>{c.credential}</p>
              <p>
                Issued {date(c.issued_at)} by {c.issuer}
              </p>
              <p>{c.skills.join(" · ")}</p>
              <div className="actions">
                <Button
                  variant="outline"
                  onClick={() =>
                    act(() => navigator.clipboard.writeText(url), "URL copied")
                  }
                >
                  Copy credential URL
                </Button>
                {c.status === "VERIFIED" && (
                  <>
                    {owner && (
                      <Button
                        onClick={() =>
                          act(async () => {
                            const { download } = await import("./Dashboard");
                            await download(
                              "/certificate/" + c.credential,
                              c.credential + ".pdf",
                            );
                          }, "")
                        }
                      >
                        Download certificate
                      </Button>
                    )}
                    {!c.simulated && (
                      <>
                        <Button
                          variant="outline"
                          onClick={() =>
                            act(
                              () =>
                                navigator.share
                                  ? navigator.share({ url, title: c.title })
                                  : navigator.clipboard.writeText(url),
                              typeof navigator.share === "function"
                                ? ""
                                : "Link copied",
                            )
                          }
                        >
                          Share credential
                        </Button>
                        <Button asChild>
                          <a
                            target="_blank"
                            rel="noreferrer"
                            href={
                              "https://www.linkedin.com/profile/add?" +
                              new URLSearchParams({
                                startTask: "CERTIFICATION_NAME",
                                name: c.title,
                                organizationName: c.issuer,
                                certUrl: url,
                                certId: c.credential,
                                issueYear: String(
                                  new Date(c.issued_at).getFullYear(),
                                ),
                                issueMonth: String(
                                  new Date(c.issued_at).getMonth() + 1,
                                ),
                              })
                            }
                          >
                            Add to LinkedIn
                          </a>
                        </Button>
                      </>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
