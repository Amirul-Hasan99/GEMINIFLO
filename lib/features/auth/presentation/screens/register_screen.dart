import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../../../core/router/route_names.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/utils/validators.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/product_image.dart';
import '../providers/auth_provider.dart';
import '../widgets/auth_form_field.dart';
import '../widgets/google_sign_in_web_button_stub.dart'
    if (dart.library.js_interop) '../widgets/google_sign_in_web_button_web.dart'
    as google_web_button;
import '../../data/datasources/google_auth_service.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _usernameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _picker = ImagePicker();
  String? _avatarData;
  bool _isPickingAvatar = false;
  bool _agreeToTerms = true;
  bool _emailVerificationPending = false;
  bool _emailVerificationAccountCreated = false;
  bool _emailAlreadyVerified = false;
  bool _isEmailVerificationBusy = false;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _usernameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _register() async {
    if (!_formKey.currentState!.validate()) return;
    if (!_agreeToTerms) {
      _showAuthMessage('Setujui Syarat & Ketentuan untuk melanjutkan.');
      return;
    }
    setState(() => _isEmailVerificationBusy = true);
    try {
      final verification = await GoogleAuthService.instance
          .beginEmailVerification(
            email: _emailCtrl.text.trim().toLowerCase(),
            password: _passCtrl.text,
          );
      if (!mounted) return;
      setState(() {
        _emailVerificationAccountCreated = verification.accountCreated;
        _emailAlreadyVerified = verification.emailVerified;
        _emailVerificationPending = true;
      });
    } catch (error) {
      _showAuthMessage(error.toString().replaceFirst('Bad state: ', ''));
    } finally {
      if (mounted) setState(() => _isEmailVerificationBusy = false);
    }
  }

  Future<void> _completeEmailRegistration() async {
    final email = _emailCtrl.text.trim().toLowerCase();
    final password = _passCtrl.text;
    setState(() => _isEmailVerificationBusy = true);
    try {
      final idToken = await GoogleAuthService.instance.verifiedEmailIdToken(
        email: email,
        password: password,
      );
      final success = await ref
          .read(authStateProvider.notifier)
          .register(
            name: _nameCtrl.text.trim(),
            username: _usernameCtrl.text.trim(),
            email: email,
            phone: _phoneCtrl.text.trim(),
            avatar: _avatarData,
            firebaseIdToken: idToken,
            password: password,
            passwordConfirmation: password,
          );
      if (!mounted) return;
      if (!success) {
        _showAuthMessage(
          ref.read(authStateProvider).errorMessage ??
              'Pendaftaran gagal. Silakan coba kembali.',
        );
        return;
      }
      if (_emailVerificationAccountCreated) {
        await GoogleAuthService.instance.discardTemporaryEmailAccount(idToken);
      }
      if (!mounted) return;
      context.go(RouteNames.home);
    } catch (error) {
      _showAuthMessage(error.toString().replaceFirst('Bad state: ', ''));
    } finally {
      if (mounted) setState(() => _isEmailVerificationBusy = false);
    }
  }

  Future<void> _resendEmailVerification() async {
    setState(() => _isEmailVerificationBusy = true);
    try {
      await GoogleAuthService.instance.resendEmailVerification(
        email: _emailCtrl.text.trim().toLowerCase(),
        password: _passCtrl.text,
      );
      _showAuthMessage(
        'Tautan verifikasi dikirim ulang. Periksa kotak masuk email.',
      );
    } catch (error) {
      _showAuthMessage(error.toString().replaceFirst('Bad state: ', ''));
    } finally {
      if (mounted) setState(() => _isEmailVerificationBusy = false);
    }
  }

  Future<void> _loginWithGoogle() async {
    final success = await ref
        .read(authStateProvider.notifier)
        .loginWithGoogle();
    if (!mounted) return;
    if (success) {
      context.go(RouteNames.home);
    } else {
      _showAuthMessage(
        ref.read(authStateProvider).errorMessage ??
            'Daftar dengan Google gagal. Coba lagi.',
      );
    }
  }

  Future<void> _registerWithGoogleIdToken(String token) async {
    final success = await ref
        .read(authStateProvider.notifier)
        .loginWithGoogleIdToken(token);
    if (!mounted) return;
    if (success) {
      context.go(RouteNames.home);
    } else {
      _showAuthMessage(
        ref.read(authStateProvider).errorMessage ??
            'Daftar dengan Google gagal. Coba lagi.',
      );
    }
  }

  void _showAuthMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), backgroundColor: AppColors.statusError),
    );
  }

  Future<void> _pickProfilePhoto() async {
    setState(() => _isPickingAvatar = true);
    try {
      final image = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 640,
        maxHeight: 640,
        imageQuality: 70,
      );
      if (image == null) return;
      final bytes = await image.readAsBytes();
      final extension = image.name.split('.').last.toLowerCase();
      final mimeType =
          image.mimeType ??
          switch (extension) {
            'png' => 'image/png',
            'webp' => 'image/webp',
            _ => 'image/jpeg',
          };
      if (!mounted) return;
      setState(
        () => _avatarData = 'data:$mimeType;base64,${base64Encode(bytes)}',
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Foto tidak dapat dibuka. Coba pilih gambar lain.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isPickingAvatar = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authStateProvider);
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        elevation: 0,
        title: const Text(
          'Daftar Akun Baru',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
        ),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new, size: 18),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go(RouteNames.login),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: _emailVerificationPending
              ? _buildVerificationPrompt()
              : Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Center(
                        child: Column(
                          children: [
                            Stack(
                              alignment: Alignment.bottomRight,
                              children: [
                                Container(
                                  width: 104,
                                  height: 104,
                                  padding: const EdgeInsets.all(3),
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: AppColors.surfaceWhite,
                                    border: Border.all(
                                      color: AppColors.secondary,
                                      width: 2,
                                    ),
                                  ),
                                  child: ClipOval(
                                    child: _avatarData == null
                                        ? const ColoredBox(
                                            color: AppColors.background,
                                            child: Icon(
                                              Icons.person_outline_rounded,
                                              size: 58,
                                              color: AppColors.textMuted,
                                            ),
                                          )
                                        : ProductImage(
                                            source: _avatarData,
                                            fit: BoxFit.cover,
                                          ),
                                  ),
                                ),
                                CircleAvatar(
                                  radius: 18,
                                  backgroundColor: AppColors.primary,
                                  child: _isPickingAvatar
                                      ? const SizedBox(
                                          width: 16,
                                          height: 16,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2,
                                            color: Colors.white,
                                          ),
                                        )
                                      : IconButton(
                                          tooltip: 'Pilih foto profil dari perangkat',
                                          onPressed: _pickProfilePhoto,
                                          padding: EdgeInsets.zero,
                                          icon: const Icon(
                                            Icons.camera_alt_outlined,
                                            size: 18,
                                            color: Colors.white,
                                          ),
                                        ),
                                ),
                              ],
                            ),
                            OutlinedButton.icon(
                              onPressed: _isPickingAvatar
                                  ? null
                                  : _pickProfilePhoto,
                              icon: Icon(
                                _avatarData == null
                                    ? Icons.photo_library_outlined
                                    : Icons.check_circle_outline,
                                size: 18,
                              ),
                              label: Text(
                                _avatarData == null
                                    ? 'Pilih Foto Profil dari Perangkat'
                                    : 'Foto Profil Dipilih · Ganti Foto',
                              ),
                            ),
                            const Text(
                              'Foto ini akan tersimpan pada profil akun Anda.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 11,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xl),
                      AuthFormField(
                        label: 'Nama Lengkap',
                        hint: 'masukkan nama lengkap Anda',
                        controller: _nameCtrl,
                        prefixIcon: Icons.badge_outlined,
                        textInputAction: TextInputAction.next,
                        validator: (value) =>
                            Validators.required(value, 'Nama lengkap'),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      AuthFormField(
                        label: 'Username',
                        hint: 'buat username, contoh: amirul_01',
                        controller: _usernameCtrl,
                        prefixIcon: Icons.person_outline,
                        textInputAction: TextInputAction.next,
                        validator: (value) {
                          final username = value?.trim() ?? '';
                          if (username.isEmpty) return 'Username wajib diisi.';
                          if (!RegExp(r'^[a-zA-Z0-9][a-zA-Z0-9._]{2,29}$')
                              .hasMatch(username)) {
                            return 'Gunakan 3–30 karakter: huruf, angka, titik, atau garis bawah.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: AppSpacing.md),
                      AuthFormField(
                        label: 'Email',
                        hint: 'nama@email.com',
                        controller: _emailCtrl,
                        keyboardType: TextInputType.emailAddress,
                        prefixIcon: Icons.email_outlined,
                        textInputAction: TextInputAction.next,
                        validator: Validators.email,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      AuthFormField(
                        label: 'Nomor Telepon / WhatsApp (Wajib)',
                        hint: 'contoh: 081234567890',
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                        prefixIcon: Icons.phone_outlined,
                        textInputAction: TextInputAction.next,
                        validator: Validators.phone,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      AuthFormField(
                        label: 'Password',
                        hint: 'masukkan password Anda',
                        controller: _passCtrl,
                        isPassword: true,
                        prefixIcon: Icons.lock_outlined,
                        textInputAction: TextInputAction.done,
                        validator: (v) {
                          if (v == null || v.isEmpty) {
                            return 'Password wajib diisi';
                          }
                          if (v.length < 6) {
                            return 'Password minimal 6 karakter';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: AppSpacing.md),
                      // Terms agreement
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          SizedBox(
                            width: 20,
                            height: 20,
                            child: Checkbox(
                              value: _agreeToTerms,
                              onChanged: (v) =>
                                  setState(() => _agreeToTerms = v ?? true),
                              activeColor: AppColors.primary,
                              side: const BorderSide(color: AppColors.border),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(4),
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Text(
                              'Saya menyetujui Syarat & Ketentuan Geminiflo',
                              style: TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 13,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.xl),
                      AppButton(
                        text: 'Daftar Sekarang',
                        onPressed: _register,
                        isLoading:
                            _isEmailVerificationBusy || authState.isLoading,
                        width: double.infinity,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      const Center(
                        child: Text(
                          'atau',
                          style: TextStyle(color: AppColors.textSecondary),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      if (kIsWeb)
                        google_web_button.GoogleSignInWebButton(
                          enabled:
                              !authState.isLoading && !_isEmailVerificationBusy,
                          isSignUp: true,
                          onIdToken: _registerWithGoogleIdToken,
                          onError: (error) =>
                              _showAuthMessage(error.toString()),
                        )
                      else
                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: OutlinedButton.icon(
                            onPressed:
                                authState.isLoading || _isEmailVerificationBusy
                                ? null
                                : _loginWithGoogle,
                            icon: const Text(
                              'G',
                              style: TextStyle(
                                color: Color(0xFF4285F4),
                                fontSize: 22,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            label: const Text('Daftar dengan Google'),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppColors.textPrimary,
                              side: const BorderSide(color: AppColors.border),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(10),
                              ),
                            ),
                          ),
                        ),
                      const SizedBox(height: AppSpacing.xs),
                      const Center(
                        child: Text(
                          'Email dan Google akan diverifikasi sebelum akun dibuat.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      Center(
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const Text(
                              'Sudah punya akun? ',
                              style: TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 14,
                              ),
                            ),
                            GestureDetector(
                              onTap: () => context.pop(),
                              child: const Text(
                                'Masuk',
                                style: TextStyle(
                                  color: AppColors.primary,
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
        ),
      ),
    );
  }

  Widget _buildVerificationPrompt() {
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(
            Icons.mark_email_read_outlined,
            size: 64,
            color: AppColors.primary,
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            'Verifikasi email Anda',
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            _emailAlreadyVerified
                ? 'Email ${_emailCtrl.text.trim()} sudah terverifikasi. Anda dapat melanjutkan pendaftaran.'
                : 'Kami mengirim tautan verifikasi ke ${_emailCtrl.text.trim()}. Buka email tersebut, tekan tautannya, lalu kembali ke sini.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.textSecondary, height: 1.5),
          ),
          const SizedBox(height: AppSpacing.xl),
          AppButton(
            text: 'Saya Sudah Verifikasi',
            onPressed: _completeEmailRegistration,
            isLoading:
                _isEmailVerificationBusy ||
                ref.watch(authStateProvider).isLoading,
            width: double.infinity,
          ),
          const SizedBox(height: AppSpacing.sm),
          if (!_emailAlreadyVerified)
            OutlinedButton(
              onPressed: _isEmailVerificationBusy
                  ? null
                  : _resendEmailVerification,
              child: const Text('Kirim Ulang Tautan'),
            ),
          TextButton(
            onPressed: _isEmailVerificationBusy
                ? null
                : () => setState(() => _emailVerificationPending = false),
            child: const Text('Kembali ke formulir'),
          ),
        ],
      ),
    );
  }
}
