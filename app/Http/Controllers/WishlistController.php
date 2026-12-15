<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Wishlist;

class WishlistController extends Controller
{
    /**
     * Get the authenticated user's favorite product IDs.
     */
    public function index(Request $request)
    {
        $userId = $request->user()->id;
        
        $favoriteIds = Wishlist::where('user_id', $userId)
            ->whereHas('product', function ($q) {
                $q->where('is_available_on_app', true)->where('is_hidden', false);
            })
            ->pluck('product_id')
            ->toArray();

        return response()->json([
            'success' => true,
            'favorite_ids' => $favoriteIds
        ]);
    }

    /**
     * Toggle a product in the authenticated user's wishlist.
     */
    public function toggle(Request $request)
    {
        $request->validate([
            'product_id' => 'required|exists:products,id'
        ]);

        $userId = $request->user()->id;
        $productId = $request->product_id;

        if (!\App\Models\Product::visible()->where('id', $productId)->exists()) {
            Wishlist::where('user_id', $userId)->where('product_id', $productId)->delete();
            return response()->json([
                'success' => false,
                'message' => 'هذا المنتج غير متاح حالياً'
            ], 422);
        }

        $wishlist = Wishlist::where('user_id', $userId)
            ->where('product_id', $productId)
            ->first();

        if ($wishlist) {
            $wishlist->delete();
            $action = 'removed';
        } else {
            Wishlist::create([
                'user_id' => $userId,
                'product_id' => $productId
            ]);
            $action = 'added';
        }

        $favoriteIds = Wishlist::where('user_id', $userId)
            ->whereHas('product', function ($q) {
                $q->where('is_available_on_app', true)->where('is_hidden', false);
            })
            ->pluck('product_id')
            ->toArray();

        return response()->json([
            'success' => true,
            'action' => $action,
            'favorite_ids' => $favoriteIds
        ]);
    }
}
