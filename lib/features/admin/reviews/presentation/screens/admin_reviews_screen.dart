import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../../core/theme/app_colors.dart';
import '../../../../../core/theme/app_spacing.dart';
import '../../../../../core/widgets/admin_bottom_nav.dart';
import '../../../../../core/widgets/product_image.dart';
import '../../../../reviews/domain/review.dart';
import '../../../../reviews/presentation/providers/review_provider.dart';

class AdminReviewsScreen extends ConsumerWidget {
  const AdminReviewsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reviews = ref.watch(adminReviewsProvider);
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        title: const Text('Ulasan Pelanggan'),
      ),
      bottomNavigationBar: const AdminBottomNav(currentIndex: 4),
      body: reviews.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(child: Text('Gagal memuat ulasan: $error')),
        data: (items) => items.isEmpty
            ? const Center(child: Text('Belum ada ulasan pelanggan.'))
            : RefreshIndicator(
                onRefresh: () async {
                  ref.invalidate(adminReviewsProvider);
                  await ref.read(adminReviewsProvider.future);
                },
                child: ListView.separated(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  itemCount: items.length,
                  separatorBuilder: (_, _) =>
                      const SizedBox(height: AppSpacing.sm),
                  itemBuilder: (context, index) {
                    final review = items[index];
                    return Card(
                      color: Colors.white,
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => _showReviewDetails(context, ref, review),
                        child: Padding(
                          padding: const EdgeInsets.all(AppSpacing.md),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: SizedBox(
                                      width: 64,
                                      height: 64,
                                      child:
                                          review.productImageUrl == null ||
                                              review.productImageUrl!.isEmpty
                                          ? const ColoredBox(
                                              color: AppColors.surfaceElevated,
                                              child: Icon(
                                                Icons.local_florist_outlined,
                                                color: AppColors.primary,
                                              ),
                                            )
                                          : ProductImage(
                                              source: review.productImageUrl!,
                                              fit: BoxFit.cover,
                                            ),
                                    ),
                                  ),
                                  const SizedBox(width: AppSpacing.sm),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          review.productName,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          review.customerName,
                                          style: const TextStyle(
                                            color: AppColors.textSecondary,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const Icon(
                                    Icons.chevron_right,
                                    color: AppColors.textMuted,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                '${List.filled(review.rating, '★').join()}${List.filled(5 - review.rating, '☆').join()}',
                                style: const TextStyle(
                                  color: Color(0xFFB7791F),
                                  fontSize: 17,
                                ),
                              ),
                              if (review.comment.isNotEmpty) ...[
                                const SizedBox(height: 6),
                                Text(review.comment),
                              ],
                              const SizedBox(height: 6),
                              Text(
                                'Booking ${review.bookingId} · ${review.createdAt.day}/${review.createdAt.month}/${review.createdAt.year}',
                                style: const TextStyle(
                                  color: AppColors.textMuted,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
      ),
    );
  }

  Future<void> _showReviewDetails(
    BuildContext context,
    WidgetRef ref,
    Review review,
  ) async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Detail Ulasan'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SizedBox(
                  width: double.infinity,
                  height: 180,
                  child:
                      review.productImageUrl == null ||
                          review.productImageUrl!.isEmpty
                      ? const ColoredBox(
                          color: AppColors.surfaceElevated,
                          child: Icon(
                            Icons.local_florist_outlined,
                            color: AppColors.primary,
                            size: 48,
                          ),
                        )
                      : ProductImage(
                          source: review.productImageUrl!,
                          fit: BoxFit.cover,
                        ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Text(
                review.productName,
                style: Theme.of(context).textTheme.titleMedium
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              Text('Pembeli: ${review.customerName}'),
              const SizedBox(height: AppSpacing.sm),
              Text(
                '${List.filled(review.rating, '★').join()}${List.filled(5 - review.rating, '☆').join()}',
                style: const TextStyle(
                  color: Color(0xFFB7791F),
                  fontSize: 20,
                  letterSpacing: 2,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                review.comment.isEmpty ? 'Tidak ada komentar.' : review.comment,
              ),
              const SizedBox(height: AppSpacing.md),
              const Divider(),
              Text('ID booking: ${review.bookingId}'),
              const SizedBox(height: 4),
              Text(
                'Dikirim ${review.createdAt.day}/${review.createdAt.month}/${review.createdAt.year}',
                style: const TextStyle(color: AppColors.textMuted),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Tutup'),
          ),
          TextButton.icon(
            onPressed: () =>
                _confirmDeleteReview(context, dialogContext, ref, review),
            icon: const Icon(
              Icons.delete_outline,
              color: AppColors.statusError,
            ),
            label: const Text(
              'Hapus ulasan',
              style: TextStyle(color: AppColors.statusError),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmDeleteReview(
    BuildContext context,
    BuildContext detailContext,
    WidgetRef ref,
    Review review,
  ) async {
    final confirmed = await showDialog<bool>(
      context: detailContext,
      builder: (confirmContext) => AlertDialog(
        title: const Text('Hapus ulasan?'),
        content: Text(
          'Ulasan untuk ${review.productName} akan dihapus. Rating produk akan dihitung ulang.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(confirmContext, false),
            child: const Text('Batal'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.statusError,
            ),
            onPressed: () => Navigator.pop(confirmContext, true),
            child: const Text('Hapus'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await ref.read(reviewDataSourceProvider).deleteAdminReview(review.id);
      ref.invalidate(adminReviewsProvider);
      ref.invalidate(productReviewsProvider(review.productId));
      if (detailContext.mounted) Navigator.pop(detailContext);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Ulasan berhasil dihapus.')),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Ulasan gagal dihapus: $error')));
      }
    }
  }
}
