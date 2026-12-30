import React, { useState, useEffect } from 'react';
import { 
  Shield, User, Plus, Trash2, Edit2, Lock, Check, X, Search, AlertCircle, Sparkles, Mail, Key
} from 'lucide-react';
import { UserAccount } from '../../types/auth';
import { loadAllUsers, saveAllUsers } from '../../lib/authStore';

export const AdminAccountManager: React.FC = () => {
  const [users, setUsers] = useState<UserAccount[]>(loadAllUsers);
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditingUser, setIsEditingUser] = useState<UserAccount | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Form State
  const [formUsername, setFormUsername] = useState('');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<'admin' | 'user'>('user');
  const [formPassword, setFormPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    const handleStorageChange = () => {
      setUsers(loadAllUsers());
    };
    window.addEventListener('steam_users_changed', handleStorageChange);
    return () => {
      window.removeEventListener('steam_users_changed', handleStorageChange);
    };
  }, []);

  const filteredUsers = users.filter(u => 
    u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const openCreateModal = () => {
    setIsCreatingNew(true);
    setIsEditingUser(null);
    setFormUsername('');
    setFormName('');
    setFormEmail('');
    setFormRole('user');
    setFormPassword('');
    setErrorMsg('');
    setSuccessMsg('');
  };

  const openEditModal = (user: UserAccount) => {
    setIsEditingUser(user);
    setIsCreatingNew(false);
    setFormUsername(user.username);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormRole(user.role);
    setFormPassword(user.password || '');
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formUsername.trim() || !formName.trim() || !formEmail.trim()) {
      setErrorMsg('Please fill in all required fields.');
      return;
    }

    if (isCreatingNew) {
      // Check if username exists
      if (users.some(u => u.username.toLowerCase() === formUsername.trim().toLowerCase())) {
        setErrorMsg('Username already exists. Choose a unique username.');
        return;
      }

      const newUser: UserAccount = {
        id: `usr-${Date.now()}`,
        username: formUsername.trim(),
        name: formName.trim(),
        email: formEmail.trim(),
        role: formRole,
        password: formPassword.trim() || 'password123',
        createdAt: new Date().toISOString()
      };

      const updated = [...users, newUser];
      saveAllUsers(updated);
      setUsers(updated);
      setSuccessMsg(`Successfully created account for "${newUser.name}".`);
      setIsCreatingNew(false);
    } else if (isEditingUser) {
      const updated = users.map(u => {
        if (u.id === isEditingUser.id) {
          return {
            ...u,
            username: formUsername.trim(),
            name: formName.trim(),
            email: formEmail.trim(),
            role: formRole,
            password: formPassword.trim() || u.password
          };
        }
        return u;
      });
      saveAllUsers(updated);
      setUsers(updated);
      setSuccessMsg(`Successfully updated account for "${formName}".`);
      setIsEditingUser(null);
    }

    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleDeleteUser = (userId: string, username: string) => {
    if (username === 'admin') {
      alert("Cannot delete the primary built-in admin account.");
      return;
    }
    if (confirm(`Are you sure you want to delete user account "${username}"?`)) {
      const updated = users.filter(u => u.id !== userId);
      saveAllUsers(updated);
      setUsers(updated);
      setSuccessMsg(`Deleted account "${username}".`);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8 animate-in fade-in">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-sky-950 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/30 text-white">
            <Shield className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-white tracking-tight">Admin Account Configuration</h1>
              <span className="text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full uppercase">
                Admin Panel
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-0.5">
              Create, configure, update roles, and manage user accounts across the STEAM lab platform.
            </p>
          </div>
        </div>

        <button
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white font-bold text-sm shadow-lg shadow-indigo-500/20 flex items-center gap-2 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Account</span>
        </button>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm font-semibold animate-in fade-in">
          <Check className="w-5 h-5 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input aria-label="Search users by name, username, or email..."
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users by name, username, or email..."
            className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 font-medium"
          />
        </div>
        <div className="text-xs text-slate-400 font-semibold">
          Total Accounts: <span className="text-white font-bold">{users.length}</span>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-950/80 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 px-4">User Details</th>
                <th className="py-3.5 px-4">Username</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Created</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-sm font-medium">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white shadow-md ${
                        u.role === 'admin' 
                          ? 'bg-gradient-to-br from-indigo-500 to-purple-600 shadow-indigo-500/20' 
                          : 'bg-gradient-to-br from-sky-500 to-blue-600 shadow-sky-500/20'
                      }`}>
                        {u.role === 'admin' ? <Shield className="w-4 h-4" /> : <User className="w-4 h-4" />}
                      </div>
                      <div>
                        <div className="font-bold text-white">{u.name}</div>
                        <div className="text-xs text-slate-500 font-mono">ID: {u.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-sky-300">
                    {u.username}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-400 flex items-center gap-1.5 pt-4">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span>{u.email}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      u.role === 'admin'
                        ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                        : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    }`}>
                      {u.role === 'admin' ? <Shield className="w-3 h-3" /> : <User className="w-3 h-3" />}
                      <span>{u.role}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 font-mono">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button aria-label="Edit Account"
                        onClick={() => openEditModal(u)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Edit Account"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button aria-label="Delete Account"
                        onClick={() => handleDeleteUser(u.id, u.username)}
                        disabled={u.username === 'admin'}
                        className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        title="Delete Account"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                    No matching user accounts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {(isCreatingNew || isEditingUser) && (
        <div role="dialog" aria-modal="true" aria-label="Admin account management" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="bg-gradient-to-r from-indigo-950 to-slate-900 p-5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-400" />
                {isCreatingNew ? 'Create New User Account' : `Edit Account: ${isEditingUser?.username}`}
              </h3>
              <button 
                onClick={() => { setIsCreatingNew(false); setIsEditingUser(null); }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Username</label>
                  <input aria-label="e.g. jdoe"
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="e.g. jdoe"
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 font-medium"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Full Name</label>
                  <input aria-label="e.g. John Doe"
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. John Doe"
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Email Address</label>
                <input aria-label="e.g. john@steamlab.edu"
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="e.g. john@steamlab.edu"
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Role Assignment</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as 'admin' | 'user')}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 font-medium"
                  >
                    <option value="user">Normal User (Student)</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    {isCreatingNew ? 'Password' : 'New Password (optional)'}
                  </label>
                  <input aria-label={isCreatingNew ? 'password123' : 'Leave blank to keep current'}
                    type="text"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={isCreatingNew ? 'password123' : 'Leave blank to keep current'}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setIsCreatingNew(false); setIsEditingUser(null); }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white text-xs font-bold shadow-lg shadow-indigo-500/20 transition-all"
                >
                  {isCreatingNew ? 'Create Account' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
