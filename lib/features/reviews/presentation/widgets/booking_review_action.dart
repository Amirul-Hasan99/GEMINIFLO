import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_exception.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../auth/presentation/providers/auth_provider.dart';
import '../../../booking/presentation/providers/booking_provider.dart';
import '../providers/review_provider.dart';

class BookingReviewAction extends ConsumerWidget {
  const BookingReviewAction({
    super.key,
    required this.bookingId,
    required this.productId,
    required this.productName,
  });

  final String bookingId;
  final String productId;
  final String productName;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final review = ref.watch(bookingReviewProvider(bookingId));
    return review.when(
      loading: () => const Padding(
        padding: EdgeInsets.symmetric(vertical: AppSpacing.sm),
        child: Center(
          child: SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        ),
      ),
      error: (error, _) => TextButton.icon(
        onPressed: () => ref.invalidate(bookingReviewProvider(bookingId)),
        icon: const Icon(Icons.refresh, size: 18),
        label: const Text('Muat ulang ulasan'),
      ),
      data: (existing) => SizedBox(
        width: double.infinity,
        height: 44,
        child: existing != null
            ? OutlinedButton.icon(
                onPressed: null,
                icon: const Icon(Icons.check_circle_outline, size: 18),
                label: const Text('Ulasan terkirim'),
              )
            : OutlinedButton.icon(
                onPressed: () => _showReviewDialog(context, ref),
                icon: const Icon(Icons.star_outline, size: 18),
                label: const Text('Beri Ulasan'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.primary,
                  side: const BorderSide(color: AppColors.primary),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(9),
                  ),
                ),
              ),
      ),
    );
  }

  Future<void> _showReviewDialog(BuildContext context, WidgetRef ref) async {
    var rating = 5;
    final comment = TextEditingController();
    final shouldSubmit = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text(
            'Ulasan untuk $productName',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Bagaimana pengalaman Anda menyewa produk ini?'),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(
                    5,
                    (index) => IconButton(
                      tooltip: '${index + 1} bintang',
                      onPressed: () => setDialogState(() => rating = index + 1),
                      icon: Icon(
                        index < rating ? Icons.star : Icons.star_border,
                        color: AppColors.secondary,
                      ),
                    ),
                  ),
                ),
                TextField(
                  controller: comment,
                  maxLines: 3,
                  maxLength: 2000,
                  decoration: const InputDecoration(
                    labelText: 'Masukan atau ulasan',
                    hintText: 'Ceritakan pengalaman Anda (opsional)',
                    border: OutlineInputBorder(),
                    alignLabelWithHint: true,
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Batal'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Kirim Ulasan'),
            ),
          ],
        ),
      ),
    );
    if (shouldSubmit != true) {
      comment.dispose();
      return;
    }

    try {
      await ref
          .read(reviewDataSourceProvider)
          .submit(
            bookingId: bookingId,
            rating: rating,
            comment: comment.text.trim(),
          );
      ref.invalidate(bookingReviewProvider(bookingId));
      ref.invalidate(productReviewsProvider(productId));
      ref.invalidate(adminReviewsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Terima kasih, ulasan Anda tersimpan.')),
        );
      }
    } catch (error) {
      final isBookingNotFound =
          error is ApiException && error.statusCode == 404;
      if (isBookingNotFound) {
        await ref.read(authStateProvider.notifier).checkAuthStatus();
        await ref.read(myBookingsProvider.notifier).loadBookings();
      }
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              isBookingNotFound
                  ? 'Booking tidak ditemukan untuk akun yang sedang masuk. Pesanan sudah dimuat ulang; pastikan Anda memakai akun pembooking.'
                  : 'Ulasan gagal dikirim: $error',
            ),
          ),
        );
      }
    } finally {
      comment.dispose();
    }
  }
}
