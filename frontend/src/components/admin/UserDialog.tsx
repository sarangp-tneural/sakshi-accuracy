import { useState } from "react";
import { api, type AdminUser } from "../../api";
import { Button, Field } from "../ui/bits";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Add a user, or edit one (email and/or a new password). When editing, leave the password empty to keep it. */
export default function UserDialog({ user, onSaved, onClose }: { user?: AdminUser; onSaved: () => void; onClose: () => void }) {
  const editing = !!user;
  const toast = useToast();
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState("");

  const emailErr = !EMAIL.test(email.trim()) ? "Enter a valid email address" : "";
  const pwErr = password === "" ? (editing ? "" : "Choose a password") : password.length < 8 ? "At least 8 characters" : "";
  const changed = !editing || email.trim().toLowerCase() !== user!.email || password !== "";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (emailErr || pwErr || !changed) return;
    setBusy(true);
    setServerErr("");
    try {
      if (editing) {
        const patch: { email?: string; password?: string } = {};
        if (email.trim().toLowerCase() !== user!.email) patch.email = email.trim();
        if (password) patch.password = password;
        await api.adminEditUser(user!.id, patch);
      } else {
        await api.adminCreateUser(email.trim(), password);
      }
      toast.success(editing ? "User updated" : "User added");
      onSaved();
    } catch (err) {
      setServerErr((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? `Edit ${user!.email}` : "Add a user"} onClose={onClose}>
      <form className="stack" onSubmit={save} noValidate>
        <Field label="Email" htmlFor="au-email" error={touched ? emailErr : ""}>
          <input id="au-email" type="email" autoComplete="off" value={email} aria-invalid={touched && !!emailErr} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={editing ? "New password" : "Password"} htmlFor="au-pw" hint={editing ? "Leave empty to keep the current password" : "At least 8 characters"} error={touched ? pwErr : ""}>
          <input id="au-pw" type="text" autoComplete="off" spellCheck={false} value={password} aria-invalid={touched && !!pwErr} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {serverErr && <p className="alert" role="alert">{serverErr}</p>}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={busy || (editing && !changed)}>{busy ? "Saving…" : editing ? "Save" : "Add user"}</Button>
        </div>
      </form>
    </Modal>
  );
}
