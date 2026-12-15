<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\Request;

class QzController extends Controller
{
    /**
     * Ensure an RSA-2048 X.509 certificate and private key exist in settings for QZ Tray signing.
     * Stored in the database so cloud deployments (Hostinger, VPS, etc.) persist the same trust certificate.
     *
     * @return array{cert: string, key: string}
     */
    private function getOrCreateKeyPair(): array
    {
        $cert = Setting::get('qz_certificate_pem', '');
        $key  = Setting::get('qz_private_key_pem', '');

        if ($cert && $key && openssl_pkey_get_private($key) !== false) {
            return ['cert' => $cert, 'key' => $key];
        }

        $privateKey = openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);

        $dn = [
            'countryName'            => 'EG',
            'organizationName'       => Setting::get('receipt_name', 'Abu Eldahab POS') ?: 'Abu Eldahab POS',
            'organizationalUnitName' => 'POS Cloud Printing',
            'commonName'             => request()->getHost() ?: 'Abu Eldahab POS',
        ];

        $csr  = openssl_csr_new($dn, $privateKey, ['digest_alg' => 'sha256']);
        $x509 = openssl_csr_sign($csr, null, $privateKey, 3650, ['digest_alg' => 'sha256']);

        openssl_x509_export($x509, $certPem);
        openssl_pkey_export($privateKey, $keyPem);

        Setting::set('qz_certificate_pem', $certPem);
        Setting::set('qz_private_key_pem', $keyPem);

        return ['cert' => $certPem, 'key' => $keyPem];
    }

    /**
     * Public certificate endpoint used by QZ Tray (`qz.security.setCertificatePromise`)
     * and downloadable as `abu-eldahab-qz-cert.crt` for importing into QZ Tray Site Manager once.
     */
    public function certificate(Request $request)
    {
        $pair = $this->getOrCreateKeyPair();

        if ($request->boolean('download')) {
            return response($pair['cert'], 200)
                ->header('Content-Type', 'application/x-x509-ca-cert')
                ->header('Content-Disposition', 'attachment; filename="abu-eldahab-qz-cert.crt"');
        }

        return response()->json([
            'certificate' => $pair['cert'],
        ]);
    }

    /**
     * Sign QZ Tray WebSocket payloads using SHA-512 so QZ Tray trusts silent print calls permanently.
     */
    public function sign(Request $request)
    {
        $request->validate([
            'request' => 'required|string',
        ]);

        $pair = $this->getOrCreateKeyPair();
        $dataToSign = $request->input('request');

        $privateKey = openssl_pkey_get_private($pair['key']);
        if ($privateKey === false) {
            return response()->json(['message' => 'تعذر قراءة مفتاح التوقيع الخاص بـ QZ Tray'], 500);
        }

        $signature = '';
        $ok = openssl_sign($dataToSign, $signature, $privateKey, OPENSSL_ALGO_SHA512);
        if (!$ok) {
            return response()->json(['message' => 'فشل توقيع طلب الطباعة'], 500);
        }

        return response()->json([
            'signature' => base64_encode($signature),
        ]);
    }
}
