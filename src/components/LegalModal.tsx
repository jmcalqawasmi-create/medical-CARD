import { X } from 'lucide-react';

export type LegalDocumentType = 'terms' | 'privacy';

interface LegalModalProps {
  docType: LegalDocumentType | null;
  onClose: () => void;
}

export function LegalModal({ docType, onClose }: LegalModalProps) {
  if (!docType) return null;

  const isTerms = docType === 'terms';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 id="legal-modal-title" className="text-lg font-bold text-slate-900">
            {isTerms ? 'الشروط والأحكام — منصة JMC الطبية الأردنية' : 'سياسة الخصوصية وحماية البيانات'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-7 text-slate-700">
          {isTerms ? (
            <>
              <section>
                <h3 className="font-bold text-slate-900">1. طبيعة الخدمة والاشتراك السنوي</h3>
                <p>
                  توفر منصة JMC بطاقة خصومات طبية إلكترونية صالحة لمدة سنة ميلادية واحدة (365 يوماً)
                  من تاريخ اعتماد الدفع مقابل رسم اشتراك سنوي ثابت قدره 20 ديناراً أردنياً غير شامل
                  للتكاليف الطبية لدى العيادات.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-900">2. آلية الدفع والتحقق اليدوي</h3>
                <p>
                  يتم سداد رسم الاشتراك عبر التحويل البنكي أو خدمة CliQ ورفع صورة الإيصال داخل حساب
                  المواطن. تخضع الحوالات للمراجعة الإدارية ويتم تفعيل البطاقة وإصدار رمز QR فور
                  التحقق من وصول المبلغ.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-900">3. استخدام البطاقة الإلكترونية والخصومات</h3>
                <p>
                  البطاقة شخصية ومرتبطة بالرقم الوطني لحاملها، ولا يجوز تحويلها للغير. تلتزم
                  العيادات والمراكز الطبية المشاركة بتطبيق نسب الخصم المعتمدة والمنشورة بعد
                  موافقة إدارة JMC حصراً، بعد مسح رمز QR والتحقق من سريان البطاقة.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-900">4. نشر العروض وإخلاء المسؤولية الطبية</h3>
                <p>
                  لا يُنشر أي عرض طبي على المنصة إلا بعد مراجعته واعتماده من الإدارة. تقتصر مسؤولية
                  منصة JMC على تنظيم الخصومات المتفق عليها، بينما تتحمل العيادات المرخصة كامل
                  المسؤولية المهنية والطبية عن الخدمات العلاجية المقدمة.
                </p>
              </section>
            </>
          ) : (
            <>
              <section>
                <h3 className="font-bold text-slate-900">1. البيانات التي نجمعها</h3>
                <p>
                  تجمع المنصة البيانات الضرورية لإصدار البطاقة والتحقق من الهوية، وتشمل: الاسم
                  الكامل، الرقم الوطني، رقم الهاتف، المحافظة، وبيانات الحوالات البنكية وإيصالات
                  الدفع المرفوعة.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-900">2. حماية إيصالات الدفع والخصوصية</h3>
                <p>
                  تُحفظ إيصالات التحويل البنكي في مخزن آمن ولا يطلع عليها سوى فريق الإدارة المخول
                  بالمراجعة المالية. لا تشارك المنصة أرقام الهواتف أو الأرقام الوطنية الكاملة مع
                  العيادات؛ حيث يظهر للعيادة عند مسح QR اسم صاحب البطاقة وحالة السريان فقط.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-900">3. سجل التدقيق والنسخ الاحتياطي</h3>
                <p>
                  يتم توثيق كافة عمليات الاعتماد، الرفض، وإيقاف البطاقات في سجل تدقيق إداري لضمان
                  النزاهة، مع إمكانية أخذ نسخ احتياطية مشفرة ومحفوظة وفق ضوابط الأمن السيبراني
                  المعمول بها في المملكة الأردنية الهاشمية.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
