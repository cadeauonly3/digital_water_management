import React, { useState, useEffect } from 'react';
import { View, ScrollView, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { userService } from '../../services/userService';

export function ProfileScreen({ navigation, onClose }: { navigation?: any; onClose?: () => void }) {
  const { user, customerId, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    location: '',
    houseNumber: '',
  });
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswordForm, setShowPasswordForm] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      setLoading(true);
      if (!customerId) return;
      const data = await userService.getUserProfile(customerId);
      setForm({
        name: data.name || '',
        email: data.email || '',
        phone: data.phone || '',
        location: data.location || '',
        houseNumber: data.houseNumber || '',
      });
    } catch (error) {
      Alert.alert('Error', 'Failed to load profile');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!form.name.trim()) {
      Alert.alert('Validation', 'Name is required');
      return;
    }
    if (!customerId) return;

    try {
      setSaving(true);
      await userService.updateUserProfile(customerId, {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        location: form.location.trim(),
        houseNumber: form.houseNumber.trim(),
      });
      Alert.alert('Success', 'Profile updated successfully');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!passwordForm.oldPassword) {
      Alert.alert('Validation', 'Current password is required');
      return;
    }
    if (!passwordForm.newPassword || passwordForm.newPassword.length < 6) {
      Alert.alert('Validation', 'New password must be at least 6 characters');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      Alert.alert('Validation', 'Passwords do not match');
      return;
    }

    if (!customerId) return;
    try {
      setSaving(true);
      await userService.changePassword(customerId, {
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword,
      });
      Alert.alert('Success', 'Password changed successfully');
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setShowPasswordForm(false);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' }}>
        <ActivityIndicator size="large" color="#14b8a6" />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      {/* Header */}
      <View style={{ backgroundColor: 'white', paddingVertical: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', marginTop: 40 }}>
          <TouchableOpacity onPress={() => { onClose?.(); navigation?.goBack(); }} style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 18, color: '#14b8a6', fontWeight: '600' }}>← Back</Text>
          </TouchableOpacity>
        <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#0f172a' }}>My Profile</Text>
        <Text style={{ fontSize: 14, color: '#64748b', marginTop: 4 }}>Manage your account details</Text>
      </View>

      <View style={{ padding: 16 }}>
        {/* Profile Section */}
        <View style={{ backgroundColor: 'white', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0' }}>
          <Text style={{ fontSize: 18, fontWeight: '600', color: '#0f172a', marginBottom: 16 }}>Personal Information</Text>

          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>Full Name</Text>
            <TextInput
              value={form.name}
              onChangeText={(text) => setForm({ ...form, name: text })}
              placeholder="Enter your name"
              style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
            />
          </View>

          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>Email</Text>
            <TextInput
              value={form.email}
              onChangeText={(text) => setForm({ ...form, email: text })}
              placeholder="your@email.com"
              keyboardType="email-address"
              style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
            />
          </View>

          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>Phone</Text>
            <TextInput
              value={form.phone}
              onChangeText={(text) => setForm({ ...form, phone: text })}
              placeholder="+250 7XX XXX XXX"
              keyboardType="phone-pad"
              style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
            />
          </View>

          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>Location</Text>
            <TextInput
              value={form.location}
              onChangeText={(text) => setForm({ ...form, location: text })}
              placeholder="e.g., Kigali, Gasabo"
              style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
            />
          </View>

          <View style={{ marginBottom: 0 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>House Number</Text>
            <TextInput
              value={form.houseNumber}
              onChangeText={(text) => setForm({ ...form, houseNumber: text })}
              placeholder="e.g., KG 123 ST"
              style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
            />
          </View>

          <TouchableOpacity
            onPress={handleSaveProfile}
            disabled={saving}
            style={{
              marginTop: 20,
              paddingVertical: 14,
              backgroundColor: saving ? '#d1d5db' : '#14b8a6',
              borderRadius: 12,
            }}
          >
            {saving ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text style={{ color: 'white', fontWeight: '600', textAlign: 'center', fontSize: 14 }}>Save Profile</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Password Section */}
        <View style={{ backgroundColor: 'white', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#e2e8f0' }}>
          <TouchableOpacity
            onPress={() => setShowPasswordForm(!showPasswordForm)}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 16, borderBottomWidth: showPasswordForm ? 1 : 0, borderBottomColor: '#e2e8f0' }}
          >
            <Text style={{ fontSize: 16, fontWeight: '600', color: '#0f172a' }}>🔒 Change Password</Text>
            <Text style={{ fontSize: 18, color: '#64748b' }}>{showPasswordForm ? '−' : '+'}</Text>
          </TouchableOpacity>

          {showPasswordForm && (
            <View style={{ marginTop: 16 }}>
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>Current Password</Text>
                <TextInput
                  value={passwordForm.oldPassword}
                  onChangeText={(text) => setPasswordForm({ ...passwordForm, oldPassword: text })}
                  placeholder="Enter current password"
                  secureTextEntry
                  style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>New Password</Text>
                <TextInput
                  value={passwordForm.newPassword}
                  onChangeText={(text) => setPasswordForm({ ...passwordForm, newPassword: text })}
                  placeholder="Enter new password (min 6 characters)"
                  secureTextEntry
                  style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
                />
              </View>

              <View style={{ marginBottom: 16 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }}>Confirm Password</Text>
                <TextInput
                  value={passwordForm.confirmPassword}
                  onChangeText={(text) => setPasswordForm({ ...passwordForm, confirmPassword: text })}
                  placeholder="Confirm new password"
                  secureTextEntry
                  style={{ paddingVertical: 12, paddingHorizontal: 12, fontSize: 14, color: '#0f172a', backgroundColor: '#f1f5f9', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
                />
              </View>

              <TouchableOpacity
                onPress={handleChangePassword}
                disabled={saving}
                style={{
                  paddingVertical: 12,
                  backgroundColor: saving ? '#d1d5db' : '#f59e0b',
                  borderRadius: 12,
                }}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text style={{ color: 'white', fontWeight: '600', textAlign: 'center', fontSize: 14 }}>Update Password</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Sign Out */}
        <View style={{ marginTop: 16 }}>
          <TouchableOpacity
            onPress={() => {
              Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Sign Out',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await signOut();
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Sign out failed';
                      Alert.alert('Error', msg);
                    }
                  },
                },
              ]);
            }}
            style={{ paddingVertical: 14, backgroundColor: '#ef4444', borderRadius: 12, alignItems: 'center' }}
          >
            <Text style={{ color: 'white', fontWeight: '600', fontSize: 14 }}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}
