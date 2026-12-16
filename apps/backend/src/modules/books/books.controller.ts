import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  HttpCode,
  HttpStatus,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { ApiQuery } from "@nestjs/swagger";
import { FileInterceptor } from "@nestjs/platform-express";
import { BooksService, CreateBookDto, UpdateBookDto, SearchBooksDto } from "./books.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { UserRole } from "@prisma/client";

@Controller("books")
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  // ── Ochiq qidiruv endpointlari (auth kerak emas — @Public, INFRA-03) ──────
  // AUDIT-REPORT M16 — majburiy pagination (default 50, max 200).
  // 2026-11-01: javob { total, page, limit, data } (avval faqat massiv) —
  // fond sahifasi sahifalash uchun jami songa muhtoj; yagona chaqiruvchi
  // (apps/frontend lib/api/libraries.ts getBooks) shu bilan yangilandi.
  // Filtrlar: q (nomi/muallif/ISBN), genre, lang, available=true.
  @Public()
  @Get()
  @ApiQuery({ name: "libraryId", required: false })
  @ApiQuery({ name: "q", required: false, description: "Nomi / muallif / ISBN bo'yicha qidiruv" })
  @ApiQuery({ name: "genre", required: false })
  @ApiQuery({ name: "lang", required: false })
  @ApiQuery({ name: "available", required: false, description: "true — faqat mavjud nusxasi borlar" })
  @ApiQuery({ name: "viloyatId", required: false, description: "Shu viloyat kutubxonalari fondi" })
  @ApiQuery({ name: "tumanId", required: false, description: "Shu tuman kutubxonalari fondi" })
  @ApiQuery({ name: "activeLibraries", required: false, description: "true — faqat faol kutubxonalar" })
  @ApiQuery({ name: "page", required: false, description: "Sahifa (default 1)" })
  @ApiQuery({ name: "limit", required: false, description: "Sahifa hajmi (default 50, max 200)" })
  findAll(
    @Query("libraryId") libraryId?: string,
    @Query("q") q?: string,
    @Query("genre") genre?: string,
    @Query("lang") lang?: string,
    @Query("available") available?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("viloyatId") viloyatId?: string,
    @Query("tumanId") tumanId?: string,
    @Query("activeLibraries") activeLibraries?: string,
    @Query("lite") lite?: string
  ) {
    return this.booksService.findAll({
      libraryId,
      q,
      genre,
      lang,
      available: available === "true" || available === "1",
      viloyatId: viloyatId || undefined,
      tumanId: tumanId || undefined,
      activeLibraries: activeLibraries === "true" || activeLibraries === "1",
      lite: lite === "true" || lite === "1",
      page: page !== undefined ? Number(page) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined
    });
  }

  @Public()
  @Get("search")
  @ApiQuery({ name: "lat", required: false, description: "Foydalanuvchi joylashuvi (latitude) — yaqin do'konlarni saralash uchun" })
  @ApiQuery({ name: "lon", required: false, description: "Foydalanuvchi joylashuvi (longitude) — yaqin do'konlarni saralash uchun" })
  search(@Query() dto: SearchBooksDto) {
    return this.booksService.search(dto);
  }

  @Public()
  @Get("isbn/:isbn")
  lookupIsbn(@Param("isbn") isbn: string) {
    return this.booksService.lookupIsbn(isbn);
  }

  @Get("scan/:sifatId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.KUTUBXONACHI, UserRole.MUASSASA_ADMIN, UserRole.SUPER_ADMIN)
  scanQr(@Param("sifatId") sifatId: string) {
    return this.booksService.scanUserQr(sifatId);
  }

  // Kitob import shabloni (.xlsx) — kutubxonachi/muassasa admini to'ldirib
  // yuklash uchun. `:id` dan OLDIN turishi shart (aks holda "template" id deb
  // qabul qilinadi).
  @Get("template")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MUASSASA_ADMIN, UserRole.KUTUBXONACHI)
  async downloadTemplate(@Res() res: Response) {
    const buf = await this.booksService.buildBookTemplate();
    res.set({
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="sifat-kitob-shablon.xlsx"',
      "Content-Length": String(buf.length),
    });
    res.end(buf);
  }

  // Muqova rasmi alohida, keshlanadigan URL orqali. coverUrl bazada data-URL
  // (~80KB) bo'lib saqlanadi — ro'yxatlar/bosh sahifa HTML'iga ichma-ich
  // qo'yilsa sahifa og'irlashadi. Bu yerdan brauzer rasmni bir marta yuklab
  // keshlaydi (?v=<updatedAt> bilan versiyalanadi).
  @Public()
  @Get(":id/cover")
  async cover(@Param("id") id: string, @Res() res: Response) {
    const result = await this.booksService.getCover(id);
    if (result.kind === "redirect") {
      res.set("Cache-Control", "public, max-age=86400");
      return res.redirect(302, result.url);
    }
    res.set({
      "Content-Type": result.mime,
      "Content-Length": String(result.data.length),
      "Cache-Control": "public, max-age=604800",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(result.data);
  }

  @Public()
  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.booksService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.KUTUBXONACHI, UserRole.MUASSASA_ADMIN, UserRole.SUPER_ADMIN)
  create(@Body() dto: CreateBookDto) {
    return this.booksService.create(dto);
  }

  // BOOK-01 (Plan 02-04): Excel import is now async via BOOK_IMPORT_QUEUE.
  // The HTTP request returns 202 + { jobId } immediately; the UI polls
  // GET /books/import/:jobId/status for progress and final results.
  @Post("import")
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.KUTUBXONACHI, UserRole.MUASSASA_ADMIN, UserRole.SUPER_ADMIN)
  @UseInterceptors(FileInterceptor("file"))
  importExcel(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), // 10MB
          new FileTypeValidator({ fileType: /(xlsx|xls|spreadsheet)/ })
        ]
      })
    )
    file: Express.Multer.File & { buffer: Buffer },
    @Query("libraryId") libraryId: string,
    @CurrentUser("id") userId: string
  ) {
    return this.booksService.enqueueImport(file.buffer, libraryId, userId);
  }

  @Get("import/:jobId/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.KUTUBXONACHI, UserRole.MUASSASA_ADMIN, UserRole.SUPER_ADMIN)
  getImportStatus(@Param("jobId") jobId: string) {
    return this.booksService.getImportStatus(jobId);
  }

  // Elasticsearch `sifat_books` indeksini Postgres'dan qayta to'ldirish.
  // ?recreate=true — indeksni o'chirib, mapping bilan qayta yaratadi.
  // ES o'chiq bo'lsa 503. CLI muqobili: `npm run es:reindex -w apps/backend`.
  @Post("reindex")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiQuery({ name: "recreate", required: false, description: "true — indeksni qayta yaratish" })
  reindex(@Query("recreate") recreate?: string) {
    return this.booksService.reindexAll({ recreate: recreate === "true" || recreate === "1" });
  }

  @Put(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.KUTUBXONACHI, UserRole.MUASSASA_ADMIN, UserRole.SUPER_ADMIN)
  update(@Param("id") id: string, @Body() dto: UpdateBookDto) {
    return this.booksService.update(id, dto);
  }

  @Delete(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.KUTUBXONACHI, UserRole.MUASSASA_ADMIN, UserRole.SUPER_ADMIN)
  remove(@Param("id") id: string, @CurrentUser() user?: { sub: string; role: string }) {
    return this.booksService.remove(id, user ? { sub: user.sub, role: user.role } : undefined);
  }
}
