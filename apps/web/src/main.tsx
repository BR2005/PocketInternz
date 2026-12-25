import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { client } from "./api";
import Home, { Public, Programs, Steps, Pricing } from "./Home";
import "@fontsource-variable/plus-jakarta-sans";
import "./styles.css";
import "./motion.css";
import "./forms.css";
import Info from "./Info";
const Verify = React.lazy(() => import("./Verify"));
import Details from "./Learning";
const Account = React.lazy(() => import("./Account"));
if (localStorage.theme === "dark")
  document.documentElement.classList.add("dark");
const Resources = React.lazy(() => import("./Resources"));
const Career = React.lazy(() => import("./Career"));
const Admin = React.lazy(() => import("./Admin"));
const Dashboard = React.lazy(() => import("./Dashboard"));
function App() {
  const { pathname } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <React.Suspense fallback={<div role="status">Loading…</div>}>
      <Routes>
        <Route path="/admin/:page?" element={<Admin />} />
        <Route path="/dashboard/:page?/:id?" element={<Dashboard />} />
        <Route element={<Public />}>
          {[
            "register",
            "login",
            "verify-email",
            "forgot",
            "reset",
            "resend",
            "contact",
          ].map((p) => (
            <Route path={p} key={p} element={<Account key={p} />} />
          ))}
          {["guides", "puzzle", "packs"].map((k) => (
            <Route key={k} path={k} element={<Resources key={k} page={k} />} />
          ))}
          <Route path="career-tools/:tool?" element={<Career />} />
          <Route path="portfolio/:id" element={<Career />} />
          <Route path="programs/:slug" element={<Details />} />
          <Route path="verify/:credentialId?" element={<Verify />} />
          <Route path="*" element={<Info />} />
          <Route index element={<Home />} />
          <Route
            path="programs"
            element={
              <section className="wrap stack">
                <h1>Explore Internships</h1>
                <Programs />
              </section>
            }
          />
          <Route
            path="how-it-works"
            element={
              <>
                <Steps />
                <Pricing />
              </>
            }
          />
        </Route>
      </Routes>
    </React.Suspense>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <App />
      <Toaster richColors />
    </BrowserRouter>
  </QueryClientProvider>,
);
