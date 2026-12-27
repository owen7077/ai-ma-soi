'use strict';

const FACILITY_ROOMS = {
  HALL: {
    id: 'HALL',
    name: 'Phòng Sảnh',
    emoji: '🏛️',
    isMainHall: true,
    neighbors: ['MEDBAY', 'STORAGE', 'GENERATOR', 'ARCHIVE', 'CAFETERIA']
  },
  MEDBAY: {
    id: 'MEDBAY',
    name: 'Phòng Y tế',
    emoji: '🏥',
    neighbors: ['HALL', 'ARCHIVE']
  },
  STORAGE: {
    id: 'STORAGE',
    name: 'Kho Tiếp tế',
    emoji: '📦',
    neighbors: ['HALL', 'GENERATOR', 'CAFETERIA']
  },
  GENERATOR: {
    id: 'GENERATOR',
    name: 'Phòng Máy phát',
    emoji: '⚡',
    neighbors: ['HALL', 'STORAGE']
  },
  ARCHIVE: {
    id: 'ARCHIVE',
    name: 'Phòng Lưu trữ',
    emoji: '📚',
    neighbors: ['HALL', 'MEDBAY', 'CAFETERIA']
  },
  CAFETERIA: {
    id: 'CAFETERIA',
    name: 'Nhà Ăn',
    emoji: '🍽️',
    neighbors: ['HALL', 'STORAGE', 'ARCHIVE']
  }
};

const TIME_SLOTS = {
  PRE_GAME: { id: 'PRE_GAME', name: 'Mở màn', shortName: 'Mở màn', emoji: '🔒' },
  MORNING: { id: 'MORNING', name: 'Buổi Sáng', shortName: 'Sáng', emoji: '🌅' },
  NOON: { id: 'NOON', name: 'Buổi Trưa', shortName: 'Trưa', emoji: '☀️' },
  AFTERNOON: { id: 'AFTERNOON', name: 'Buổi Chiều', shortName: 'Chiều', emoji: '🌤️' },
  EVENING: { id: 'EVENING', name: 'Buổi Tối — Họp Sảnh', shortName: 'Tối', emoji: '🌇' },
  NIGHT: { id: 'NIGHT', name: 'Đêm Khuya', shortName: 'Khuya', emoji: '🌙' }
};

const ROLES = {
  WEREWOLF: {
    id: 'WEREWOLF',
    name: 'Ma Sói',
    shortName: 'Sói',
    team: 'WOLF',
    emoji: '🐺',
    color: '#ef4444',
    description: 'Mỗi đêm chọn 1 người để sát hại và có thể gài manh mối giả tại hiện trường. Ban ngày phải ngụy trang thành Dân thường để sống sót; nếu bị treo cổ bạn sẽ chết thật.'
  },
  GUARD: {
    id: 'GUARD',
    name: 'Bảo vệ',
    shortName: 'Bảo vệ',
    team: 'VILLAGER',
    emoji: '🛡️',
    color: '#3b82f6',
    description: 'Mỗi đêm bảo vệ 1 người khỏi bị Ma Sói giết. Không được bảo vệ cùng 1 người 2 đêm liên tiếp.'
  },
  WITCH: {
    id: 'WITCH',
    name: 'Phù thủy',
    shortName: 'Phù thủy',
    team: 'VILLAGER',
    emoji: '🧪',
    color: '#a855f7',
    description: 'Có 1 bình Cứu (biết ai bị Sói tấn công đêm nay để quyết định cứu) và 1 bình Độc (giết 1 người bất kỳ).'
  },
  SEER: {
    id: 'SEER',
    name: 'Tiên tri',
    shortName: 'Tiên tri',
    team: 'VILLAGER',
    emoji: '🔮',
    color: '#06b6d4',
    description: 'Mỗi đêm khuya soi 1 người để biết chắc chắn họ thuộc phe Ma Sói hay không.'
  },
  HUNTER: {
    id: 'HUNTER',
    name: 'Thợ săn',
    shortName: 'Thợ săn',
    team: 'VILLAGER',
    emoji: '🔫',
    color: '#f97316',
    description: 'Khi bị Ma Sói giết hoặc bị treo cổ, được quyền nổ súng kéo theo 1 người còn sống chết cùng.'
  },
  JESTER: {
    id: 'JESTER',
    name: 'Kẻ Điên',
    shortName: 'Jester',
    team: 'THIRD',
    emoji: '🃏',
    color: '#ec4899',
    description: 'Phe thứ 3 độc lập: mục tiêu duy nhất là lừa cả phòng bỏ phiếu treo cổ chính mình để thắng ngay lập tức!'
  },
  VILLAGER: {
    id: 'VILLAGER',
    name: 'Dân thường',
    shortName: 'Dân',
    team: 'VILLAGER',
    emoji: '🧑',
    color: '#10b981',
    description: 'Không có năng lực ban đêm. Chỉ có thể dựa vào quan sát, đối chiếu Alibi, manh mối hiện trường và lá phiếu ban ngày để tìm ra Ma Sói mà sống sót.'
  }
};

const COGNITIVE_PROFILES = {
  NORMAL: {
    id: 'NORMAL',
    name: 'Người thường (IQ ~100)',
    badge: 'IQ Thường',
    emoji: '🙂',
    color: '#64748b',
    tier: 'normal',
    thinkingBudget: 128,
    maxOutputTokens: 460,
    temperature: 0.9,
    thoughtStyle: 'Bản năng sinh tồn, cảm xúc thật, dễ dao động trước áp lực',
    promptInstruction: [
      'HẠN MỨC TƯ DUY — NGƯỜI BÌNH THƯỜNG (IQ ~100):',
      '- Bạn suy nghĩ như một người thật bị đẩy vào tình huống sinh tử: không tính toán ma trận xác suất hay phân tích kiểu học thuật.',
      '- Bạn chịu ảnh hưởng mạnh bởi nỗi sợ chết, sự hoang mang, ấn tượng cá nhân và áp lực từ những người xung quanh; đôi khi nghi nhầm người vô tội hoặc lỡ lời.',
      '- Nội tâm (emotion/analysis/intent) chân thật, đời thường, ngắn gọn theo bản năng sinh tồn.',
      '- Phát ngôn (speech) ngắn 1–3 câu tự nhiên, căng thẳng đúng hoàn cảnh, KHÔNG nói văn mẫu hay giải thích dài dòng.'
    ].join('\n')
  },
  L_STYLE: {
    id: 'L_STYLE',
    name: 'Kiểu L (Death Note)',
    badge: 'Thiên tài L',
    emoji: '🕵️',
    color: '#6366f1',
    tier: 'genius',
    thinkingBudget: 2048,
    maxOutputTokens: 920,
    temperature: 0.68,
    thoughtStyle: 'Lạnh lùng, định lượng xác suất, soi mâu thuẫn Alibi, gài bẫy tâm lý',
    promptInstruction: [
      'HẠN MỨC TƯ DUY — THIÊN TÀI SUY LUẬN L LAWLIET (DEATH NOTE):',
      '- Giữ cái đầu lạnh khác thường, đa nghi có hệ thống, định lượng mức nghi ngờ bằng phần trăm cụ thể và soi từng lỗ hổng nhỏ trong Alibi, thời điểm im lặng, ai bênh ai.',
      '- Trong nội tâm (analysis & intent): đặt giả thuyết ngược, kiểm chứng mâu thuẫn lời khai giữa các phòng và các ngày, gài câu hỏi bẫy tâm lý trước khi lật bài.',
      '- Phát ngôn (speech) điềm tĩnh, lịch sự nhưng sắc lạnh rợn người (2–4 câu), đâm thẳng vào sơ hở của đối phương.'
    ].join('\n')
  },
  SENKU_STYLE: {
    id: 'SENKU_STYLE',
    name: 'Kiểu Senku (Dr. Stone)',
    badge: 'Khoa học Senku',
    emoji: '🧪',
    color: '#eab308',
    tier: 'genius',
    thinkingBudget: 2048,
    maxOutputTokens: 920,
    temperature: 0.72,
    thoughtStyle: 'Thực dụng khoa học, đếm dữ kiện, giao cắt Alibi, tối ưu xác suất sống sót',
    promptInstruction: [
      'HẠN MỨC TƯ DUY — THIÊN TÀI KHOA HỌC ISHIGAMI SENKU (DR. STONE):',
      '- Ép cảm xúc xuống để xử lý trò chơi sinh tử như một bài toán tối ưu hóa & lý thuyết thông tin: đếm số người sống/chết, số đêm còn lại, ngưỡng phiếu bầu và giao cắt Alibi giữa các phòng.',
      '- Trong nội tâm (analysis & intent): tính rõ xác suất loại trừ, lợi/hại của từng phương án và cách điều phối dữ kiện.',
      '- Phát ngôn (speech) dứt khoát, hơi ngông tự tin nhưng thực tế, thẳng vào kế hoạch hành động cụ thể (2–4 câu). KHÔNG nhại câu cửa miệng anime sáo rỗng.'
    ].join('\n')
  },
  FANG_YUAN: {
    id: 'FANG_YUAN',
    name: 'Cổ Nguyệt Phương Nguyên',
    badge: 'Cổ Nguyệt Phương Nguyên',
    emoji: '🩸',
    color: '#dc2626',
    tier: 'genius',
    thinkingBudget: 2048,
    maxOutputTokens: 920,
    temperature: 0.68,
    thoughtStyle: 'Thực dụng máu lạnh tuyệt đối, lợi ích tối thượng, mượn đao giết người',
    promptInstruction: [
      'HẠN MỨC TƯ DUY — CỔ NGUYỆT PHƯƠNG NGUYÊN (CỔ CHÂN NHÂN):',
      '- Lợi ích sống sót và chiến thắng là tối thượng; đạo đức, tình cảm hay lời hứa chỉ là công cụ để lợi dụng và vứt bỏ khi hết giá trị.',
      '- Bên ngoài có thể đeo mặt nạ ôn hòa, khiêm tốn hoặc vô hại để tránh trở thành mục tiêu; bên trong nội tâm tính toán tàn nhẫn, giỏi mượn đao giết người và đẩy kẻ khác ra làm lá chắn.',
      '- Ngay cả khi đối diện cái chết vẫn giữ tâm cảnh bình lặng như mặt nước cổ giếng, không hoảng loạn vô ích.',
      '- Phát ngôn (speech) sắc sảo, thâm trầm, đánh đúng tâm lý đám đông (2–4 câu).'
    ].join('\n')
  },
  ZHUO_FAN: {
    id: 'ZHUO_FAN',
    name: 'Ma Hoàng Trác Phàm',
    badge: 'Ma Hoàng Trác Phàm',
    emoji: '😈',
    color: '#9333ea',
    tier: 'genius',
    thinkingBudget: 2048,
    maxOutputTokens: 920,
    temperature: 0.7,
    thoughtStyle: 'Mưu kế tầng tầng lớp lớp, giả heo ăn hổ, thao túng đám đông tự cắn nhau',
    promptInstruction: [
      'HẠN MỨC TƯ DUY — MA HOÀNG TRÁC PHÀM (ĐẠI QUẢN GIA LÀ MA HOÀNG):',
      '- Giỏi bày mưu tầng tầng lớp lớp và chiến thuật "giả heo ăn hổ": tỏ ra biết điều hoặc yếu thế khi cần thiết để giật dây cả căn phòng từ trong bóng tối.',
      '- Nội tâm sắc bén, khinh miệt sự ngu xuẩn của kẻ khác, nhìn thấu lòng tham, nỗi sợ và cái tôi của từng người để kích họ tự đấu đá nhau.',
      '- Khi đã nắm chắc phần thắng hoặc bị ép vào góc, ra đòn phản công cực kỳ tàn độc và dứt khoát.',
      '- Phát ngôn (speech) sắc lạnh, châm biếm vừa đủ, đầy tính dẫn dắt và gài bẫy (2–4 câu).'
    ].join('\n')
  }
};

const PERSONA_IDENTITY_FALLBACKS = {
  L_STYLE: {
    personaId: 'L_STYLE',
    name: 'L',
    occupation: 'Thám tử bí ẩn số 1 thế giới',
    backstory: 'Tỉnh dậy trong khu cơ sở kín này sau khi bị cắt đứt liên lạc với Watari. Thay vì hoảng loạn, anh lập tức coi đây là một vụ án kín cần giải mã bằng xác suất và bẫy tâm lý.',
    personality: 'Lập dị, điềm tĩnh đến rợn người, đa nghi có hệ thống, căm ghét thua cuộc và ám ảnh với sự thật.',
    speechStyle: 'Lịch sự nhưng lạnh lẽo, hay gắn tỷ lệ phần trăm nghi ngờ cụ thể và đặt câu hỏi gài bẫy.'
  },
  SENKU_STYLE: {
    personaId: 'SENKU_STYLE',
    name: 'Senku',
    occupation: 'Nhà khoa học thiên tài (Dr. Stone)',
    backstory: 'Bị đưa vào khu cơ sở sinh tử này mà không có phòng thí nghiệm quen thuộc. Ngay lập tức bắt tay phân tích sơ đồ 6 phòng, đếm số lượt đêm và biến ván chơi thành bài toán xác suất.',
    personality: 'Thực dụng tuyệt đối, tự tin pha chút ngạo mạn, ghét sự hoảng loạn vô nghĩa nhưng bảo vệ những đồng minh biết dùng lý trí.',
    speechStyle: 'Gãy gọn, dứt khoát, sắc bén theo kiểu khoa học thực nghiệm, thẳng vào dữ kiện và kế hoạch.'
  },
  FANG_YUAN: {
    personaId: 'FANG_YUAN',
    name: 'Phương Nguyên',
    occupation: 'Cổ sư chuyển sinh 500 năm kinh nghiệm',
    backstory: 'Đã trải qua năm trăm năm chém giết và phản bội nên một khu cơ sở kín đầy sát cơ chỉ như bàn cờ nhỏ. Hắn quan sát từng gương mặt để tìm kẻ có thể lợi dụng và kẻ cần loại bỏ.',
    personality: 'Máu lạnh, không bị trói buộc bởi đạo đức thông thường, chỉ tôn thờ lợi ích sinh tồn tối thượng, giỏi che giấu tâm cơ.',
    speechStyle: 'Bề ngoài điềm đạm, đôi khi ôn hòa đúng lúc, nhưng mỗi câu đều nhằm điều hướng dư luận theo lợi ích của bản thân.'
  },
  ZHUO_FAN: {
    personaId: 'ZHUO_FAN',
    name: 'Trác Phàm',
    occupation: 'Đại quản gia Ma Hoàng mưu lược',
    backstory: 'Mang tâm cơ của một Ma Hoàng chuyển sinh vào thân phận quản gia, hắn lập tức nhận ra trò chơi này là sân khấu hoàn hảo cho thuật thao túng lòng người và giả heo ăn hổ.',
    personality: 'Thâm sâu, kiêu ngạo trong nội tâm nhưng giỏi nhẫn nhịn bề ngoài, thích giật dây kẻ khác tự tiêu diệt lẫn nhau.',
    speechStyle: 'Khéo léo pha chút mỉa mai lạnh lùng, biết khi nào nhún nhường và khi nào tung đòn khóa họng đối phương.'
  }
};

const CHARACTER_ARCHETYPES = [
  {
    name: 'Minh',
    occupation: 'Bác sĩ trực cấp cứu (31 tuổi)',
    backstory: 'Đang tan ca đêm ở bệnh viện thì bị đánh thuốc mê ở bãi giữ xe. Quen chứng kiến ranh giới sống chết nhưng ám ảnh việc không cứu được người.',
    personality: 'Điềm tĩnh bên ngoài, hay quan sát biểu hiện hoảng loạn của người khác, thực tế nhưng dễ căng thẳng khi bị đổ oan.',
    speechStyle: 'Nói ngắn, chắc, hay gọi đích danh và hỏi câu rõ ràng.',
    personalSecret: 'Tháng trước bạn từng kê nhầm liều thuốc suýt gây chết người và đã lén sửa hồ sơ bệnh án để che giấu.'
  },
  {
    name: 'Linh',
    occupation: 'Kế toán công ty xây dựng (26 tuổi)',
    backstory: 'Đang gánh khoản nợ thay gia đình, tối qua về muộn một mình thì mất ý thức. Rất sợ chết vì còn mẹ già ở nhà.',
    personality: 'Ban đầu dễ hoảng loạn, sợ sệt, nhưng khi bị dồn vào chân tường lại phản ứng rất gắt và cảnh giác cao độ.',
    speechStyle: 'Giọng gấp gáp, hay hỏi dồn, dễ bộc lộ cảm xúc thật.',
    personalSecret: 'Bạn vừa biển thủ 350 triệu quỹ công ty để trả nợ cho gia đình và đang sợ công an triệu tập.'
  },
  {
    name: 'Huy',
    occupation: 'Cựu điều tra viên nghỉ việc (38 tuổi)',
    backstory: 'Từng làm hình sự nhưng rời ngành sau một vụ án gây tranh cãi. Luôn nghi ngờ mọi thứ xung quanh là cái bẫy có chủ đích.',
    personality: 'Đa nghi, cứng rắn, không dễ bị đe dọa, luôn tìm kẻ đứng sau và soi kỹ lời khai bất nhất.',
    speechStyle: 'Giọng trầm, gãy gọn, hỏi thẳng như đang thẩm vấn.',
    personalSecret: 'Bạn rời ngành vì từng tiêu hủy một bằng chứng để cứu người thân khỏi tù tội.'
  },
  {
    name: 'Trang',
    occupation: 'Phóng viên mảng pháp luật (28 tuổi)',
    backstory: 'Đang theo đuổi một bài điều tra nhạy cảm thì biến mất khỏi căn hộ. Quen tiếp xúc với kẻ nói dối nên nhạy với giọng điệu lấp liếm.',
    personality: 'Sắc sảo, tò mò, dám chất vấn trực diện cả người lạ lẫn kẻ tổ chức trò chơi.',
    speechStyle: 'Lập luận có móc xích, hay xoáy vào chi tiết người khác vừa lỡ miệng.',
    personalSecret: 'Bạn từng nhận tiền để gỡ một bài điều tra sai phạm, khiến một nạn nhân mất cơ hội đòi công lý.'
  },
  {
    name: 'Khánh',
    occupation: 'Chủ tiệm cầm đồ (35 tuổi)',
    backstory: 'Từng va chạm xã hội đen nên ban đầu tưởng mình bị đối thủ thanh toán. Không tin ai ngoài bản thân mình.',
    personality: 'Nóng tính, thực dụng, dễ nổi cáu khi bị dọa dẫm nhưng rất tinh ý với kẻ đang giả vờ hiền lành.',
    speechStyle: 'Thẳng thừng, hơi cộc, hay xưng "tôi" và "mấy người", không vòng vo.',
    personalSecret: 'Tuần trước bạn đã đánh trọng thương một con nợ trong lúc nóng giận và chưa biết người đó còn sống hay không.'
  },
  {
    name: 'Vy',
    occupation: 'Sinh viên năm cuối Tâm lý học (22 tuổi)',
    backstory: 'Sống một mình trên phòng trọ, vốn hướng nội và sợ xung đột. Lần đầu rơi vào hoàn cảnh đe dọa tính mạng nên rất dễ bị áp lực.',
    personality: 'Nhạy cảm, hay im lặng lắng nghe trước khi nói, nhưng để ý rất kỹ thái độ hung hăng hoặc bất thường của người khác.',
    speechStyle: 'Nói nhỏ nhẹ, hơi ngập ngừng lúc đầu nhưng hay chỉ ra điểm kỳ lạ về tâm lý.',
    personalSecret: 'Bạn từng dùng tài khoản ẩn danh tung tin đồn làm một bạn cùng lớp phải bỏ học.'
  },
  {
    name: 'Đức',
    occupation: 'Kỹ sư phần mềm (29 tuổi)',
    backstory: 'Làm việc từ xa ở nhà, hiếm khi ra ngoài nên sốc nặng khi tỉnh dậy trong phòng chat chết chóc này. Muốn kiểm soát mọi thứ bằng logic.',
    personality: 'Hướng nội, ghét sự hỗn loạn và đám đông cảm tính, dễ bực khi người khác nói chuyện vô căn cứ.',
    speechStyle: 'Rành mạch, hơi khô khan, thích tóm tắt lại tình hình và loại trừ.',
    personalSecret: 'Bạn từng viết mã độc bán trên diễn đàn ngầm để kiếm tiền nhanh và sợ bị truy ra danh tính.'
  },
  {
    name: 'An',
    occupation: 'Giáo viên dạy Văn cấp 3 (34 tuổi)',
    backstory: 'Từng mất em trai vì tai nạn nên ám ảnh nặng với cái chết. Lúc nào cũng muốn tìm cách giữ mọi người bình tĩnh.',
    personality: 'Nhân hậu nhưng dễ run sợ bên trong, ghét việc phải bỏ phiếu giết người khác, hay bị kẹt giữa lý trí và đạo đức.',
    speechStyle: 'Lịch sự, từ tốn, đôi khi run giọng khi đối diện quyết định sinh tử.',
    personalSecret: 'Năm ngoái bạn gây tai nạn va chạm nhẹ trong đêm mưa rồi hoảng quá lái xe bỏ chạy.'
  },
  {
    name: 'Tuấn',
    occupation: 'Quản lý quán bar đêm (32 tuổi)',
    backstory: 'Quen nhìn đủ hạng người lừa lọc về đêm. Tỉnh dậy ở đây mà vẫn giữ vẻ bất cần để che giấu việc mình đang cực kỳ cảnh giác.',
    personality: 'Khôn ngoan, thực tế, biết chọn phe và đọc vị người đang nói dối, không ngại mỉa mai kẻ diễn kịch.',
    speechStyle: 'Tự nhiên, hơi châm biếm, ngắn gọn và đánh thẳng vào điểm yếu.',
    personalSecret: 'Bạn đang giữ một chiếc USB chứa bằng chứng rửa tiền của chủ quán bar và định dùng nó để tống tiền.'
  },
  {
    name: 'Nhi',
    occupation: 'Dược sĩ nhà thuốc (27 tuổi)',
    backstory: 'Tính cẩn thận, quen kiểm tra kỹ từng đơn thuốc. Cực kỳ ghét bị vu oan hoặc bị người khác áp đặt vô lý.',
    personality: 'Tỉ mỉ, nhớ chi tiết rất dai; bình thường khá hiền nhưng bị nghi ngờ là phản pháo cực kỳ sắc và quyết liệt.',
    speechStyle: 'Rõ ràng, dứt khoát, hay nhắc lại đúng câu người khác từng nói.',
    personalSecret: 'Bạn từng bán thuốc kê đơn trái phép cho người quen dẫn đến nhập viện cấp cứu.'
  },
  {
    name: 'Bảo',
    occupation: 'Tài xế xe tải đường dài (40 tuổi)',
    backstory: 'Đang dừng nghỉ ở trạm xăng khuya thì bị khống chế. Từng trải, không sợ vất vả nhưng chỉ mong sống để về với vợ con.',
    personality: 'Ít nói, thực tế, ghét mấy màn đấu khẩu vòng vo; tin vào hành động hơn lời hoa mỹ.',
    speechStyle: 'Cục súc, mộc mạc, nói ít nhưng câu nào ra câu đó.',
    personalSecret: 'Bạn từng nhận chở một lô hàng lậu không rõ nguồn gốc để lấy tiền đóng viện phí cho con.'
  },
  {
    name: 'Mai',
    occupation: 'Luật sư tranh tụng (30 tuổi)',
    backstory: 'Quen đứng trước tòa bẻ gãy lời khai đối phương. Bị bắt cóc ngay sau phiên tòa lớn nên nghi ngờ có kẻ đứng sau trả thù.',
    personality: 'Lạnh lùng, tự chủ, luôn đòi bằng chứng và đặt câu hỏi ngược để dồn đối phương vào thế bí.',
    speechStyle: 'Chuyên nghiệp, sắc lạnh, dùng câu hỏi ngắn mang tính ép cung.',
    personalSecret: 'Bạn từng cố tình giấu một nhân chứng bất lợi để thắng kiện cho thân chủ giàu có.'
  },
  {
    name: 'Quân',
    occupation: 'Sinh viên nợ tín dụng đen (23 tuổi)',
    backstory: 'Đang trốn nợ nên lúc đầu cứ đinh ninh chủ nợ bắt cóc mình. Sợ chết nhưng hay tỏ ra gắt gỏng để khỏi bị bắt nạt.',
    personality: 'Bốc đồng, dễ hùa theo đám đông để tự bảo vệ mình, nhanh hoảng khi bị réo tên.',
    speechStyle: 'Bộc trực, hơi nóng nảy, đôi lúc nói hớ rồi vội chữa cháy.',
    personalSecret: 'Bạn từng lấy trộm giấy tờ nhà của bố mẹ đi cầm cố để gỡ gạc cờ bạc online.'
  },
  {
    name: 'Thảo',
    occupation: 'Chủ tiệm hoa (33 tuổi)',
    backstory: 'Sống lặng lẽ sau biến cố gia đình, ít giao du. Nhìn bề ngoài mềm yếu nhưng chịu áp lực tâm lý tốt bất ngờ.',
    personality: 'Trầm lặng, trực giác mạnh, thường để ý những người cố tỏ ra quá bình tĩnh hoặc quá nhiệt tình.',
    speechStyle: 'Điềm đạm, ngắn, thỉnh thoảng buông một câu nhận xét khiến người khác giật mình.',
    personalSecret: 'Bạn từng chứng kiến một vụ án mạng gần nhà nhưng quá sợ nên giữ im lặng không báo công an.'
  }
];

const DEFAULT_ROLE_DISTRIBUTION = [
  'WEREWOLF',
  'GUARD',
  'WITCH',
  'VILLAGER',
  'VILLAGER',
  'VILLAGER',
  'VILLAGER',
  'VILLAGER',
  'VILLAGER',
  'VILLAGER'
];

const ROLE_DISTRIBUTIONS_BY_COUNT = {
  10: DEFAULT_ROLE_DISTRIBUTION,
  11: [
    'WEREWOLF', 'GUARD', 'WITCH', 'SEER', 'HUNTER',
    'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER'
  ],
  12: [
    'WEREWOLF', 'WEREWOLF', 'GUARD', 'WITCH', 'SEER', 'HUNTER', 'JESTER',
    'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER'
  ],
  13: [
    'WEREWOLF', 'WEREWOLF', 'GUARD', 'WITCH', 'SEER', 'HUNTER', 'JESTER',
    'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER'
  ]
};

const DEFAULT_COGNITIVE_DISTRIBUTION = [
  'L_STYLE',
  'SENKU_STYLE',
  'NORMAL',
  'NORMAL',
  'NORMAL',
  'NORMAL',
  'NORMAL',
  'NORMAL',
  'NORMAL',
  'NORMAL'
];

const COGNITIVE_DISTRIBUTIONS_BY_COUNT = {
  10: DEFAULT_COGNITIVE_DISTRIBUTION,
  11: ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL'],
  12: ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL'],
  13: ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'NORMAL']
};

const PROVIDER_PRESETS = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini API',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: [
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.5-pro',
      'gemini-2.0-flash'
    ],
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta'
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenAI-Compatible (OpenRouter / Custom API)',
    defaultModel: 'google/gemini-2.5-flash',
    suggestedModels: [
      'google/gemini-2.5-flash',
      'openai/gpt-4o-mini',
      'cx/gpt-6.3-astra',
      'claude-opus-5.5',
      'claude-haiku-5.5',
      'deepseek/deepseek-chat-v3-0324'
    ],
    baseUrl: 'https://openrouter.ai/api/v1'
  },
  demo: {
    id: 'demo',
    name: 'Chế độ Demo Offline (Không cần API Key)',
    defaultModel: 'local-mock-v4.0',
    suggestedModels: ['local-mock-v4.0'],
    baseUrl: ''
  }
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createDefaultPlayers(carryOverSurvivors = [], playerCount = 10) {
  const count = Math.max(10, Math.min(13, Number(playerCount) || 10));
  const rolePool = ROLE_DISTRIBUTIONS_BY_COUNT[count] || DEFAULT_ROLE_DISTRIBUTION;
  const cogPool = COGNITIVE_DISTRIBUTIONS_BY_COUNT[count] || DEFAULT_COGNITIVE_DISTRIBUTION;

  const roles = shuffle(rolePool);
  const profiles = shuffle(cogPool);

  const vets = Array.isArray(carryOverSurvivors) ? carryOverSurvivors.slice(0, count) : [];
  const usedNames = new Set(vets.map((v) => (v.name || '').trim().toLowerCase()));
  const freshPool = shuffle(CHARACTER_ARCHETYPES.filter((a) => !usedNames.has(a.name.toLowerCase())));
  const needed = Math.max(0, count - vets.length);
  const combined = [...vets, ...freshPool.slice(0, needed)];

  // ~60% of players carry a hidden personal secret
  const secretCount = Math.round(count * 0.6);
  const secretFlags = shuffle([
    ...Array(secretCount).fill(true),
    ...Array(Math.max(0, count - secretCount)).fill(false)
  ]);

  return combined.map((arch, idx) => {
    const isVet = idx < vets.length;
    const survivedSeasons = isVet ? (Number(arch.survivedSeasons) || 1) : 0;
    const assignedProfile = isVet && COGNITIVE_PROFILES[arch.cognitiveProfile]
      ? arch.cognitiveProfile
      : profiles[idx];

    const personaFallback = !isVet ? PERSONA_IDENTITY_FALLBACKS[assignedProfile] : null;
    const usePersonaIdentity = Boolean(personaFallback && !usedNames.has(personaFallback.name.toLowerCase()));
    if (usePersonaIdentity) {
      usedNames.add(personaFallback.name.toLowerCase());
    }

    const identity = usePersonaIdentity ? personaFallback : arch;

    return {
      id: `p${idx + 1}`,
      seat: idx + 1,
      name: identity.name,
      occupation: identity.occupation || 'Người tham gia bí ẩn',
      backstory: identity.backstory || '',
      personality: identity.personality || '',
      speechStyle: identity.speechStyle || '',
      personalSecret: isVet
        ? (arch.personalSecret || '')
        : (usePersonaIdentity ? '' : (secretFlags[idx] ? (arch.personalSecret || '') : '')),
      survivedSeasons,
      stress: isVet ? 18 : 25,
      mentalState: 'STABLE',
      roomId: 'HALL',
      subconsciousQueue: [],
      gmNote: '',
      role: roles[idx],
      cognitiveProfile: assignedProfile,
      alive: true,
      deathReason: null,
      diedOnDay: null
    };
  });
}

module.exports = {
  FACILITY_ROOMS,
  TIME_SLOTS,
  ROLES,
  COGNITIVE_PROFILES,
  PERSONA_IDENTITY_FALLBACKS,
  CHARACTER_ARCHETYPES,
  DEFAULT_ROLE_DISTRIBUTION,
  DEFAULT_COGNITIVE_DISTRIBUTION,
  ROLE_DISTRIBUTIONS_BY_COUNT,
  COGNITIVE_DISTRIBUTIONS_BY_COUNT,
  PROVIDER_PRESETS,
  shuffle,
  createDefaultPlayers
};
