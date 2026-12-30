package com.onevault.app.autofill

import android.app.assist.AssistStructure
import android.text.InputType
import android.view.View
import android.view.autofill.AutofillId

data class ParsedAutofillFields(
    val usernameId: AutofillId? = null,
    val passwordId: AutofillId? = null,
    val usernameValue: String = "",
    val passwordValue: String = "",
    val packageName: String? = null,
    val webDomain: String? = null
) {
    val hasSaveableCredentials: Boolean
        get() = passwordValue.isNotBlank() || usernameValue.isNotBlank()

    val hasAnyField: Boolean
        get() = usernameId != null || passwordId != null
}

object AutofillStructureParser {

    fun parse(structure: AssistStructure): ParsedAutofillFields = parseAll(listOf(structure))

    fun parseAll(structures: List<AssistStructure>): ParsedAutofillFields {
        var usernameId: AutofillId? = null
        var passwordId: AutofillId? = null
        var usernameValue = ""
        var passwordValue = ""
        var webDomain: String? = null
        var packageName: String? = null

        for (structure in structures) {
            if (packageName == null) {
                packageName = structure.activityComponent?.packageName
            }
            for (i in 0 until structure.windowNodeCount) {
                val root = structure.getWindowNodeAt(i).rootViewNode ?: continue
                val collector = Collector()
                traverse(root, collector)
                if (collector.usernameId != null) {
                    if (usernameId == null || collector.usernameValue.isNotBlank()) {
                        usernameId = collector.usernameId
                    }
                    if (collector.usernameValue.isNotBlank()) {
                        usernameValue = collector.usernameValue
                    }
                }
                if (collector.passwordId != null) {
                    if (passwordId == null || collector.passwordValue.isNotBlank()) {
                        passwordId = collector.passwordId
                    }
                    if (collector.passwordValue.isNotBlank()) {
                        passwordValue = collector.passwordValue
                    }
                }
                if (webDomain == null && !collector.webDomain.isNullOrBlank()) {
                    webDomain = collector.webDomain
                }
            }
        }

        return ParsedAutofillFields(
            usernameId = usernameId,
            passwordId = passwordId,
            usernameValue = usernameValue,
            passwordValue = passwordValue,
            packageName = packageName,
            webDomain = webDomain
        )
    }

    private class Collector {
        var usernameId: AutofillId? = null
        var passwordId: AutofillId? = null
        var usernameValue: String = ""
        var passwordValue: String = ""
        var webDomain: String? = null
    }

    private fun traverse(node: AssistStructure.ViewNode, out: Collector) {
        if (out.webDomain == null && !node.webDomain.isNullOrBlank()) {
            out.webDomain = node.webDomain
        }

        val autofillId = node.autofillId
        if (autofillId != null) {
            val className = node.className?.lowercase().orEmpty()
            val isNonInputAction =
                ("button" in className && "edit" !in className) ||
                    "checkbox" in className ||
                    "switch" in className ||
                    "toggle" in className ||
                    "imageview" in className

            if (!isNonInputAction) {
                val hints = node.autofillHints?.map { it.lowercase() }.orEmpty()
                val idEntry = node.idEntry?.lowercase().orEmpty()
                val hintText = node.hint?.lowercase().orEmpty()
                val contentDesc = node.contentDescription?.toString()?.lowercase().orEmpty()
                val htmlAttrs = node.htmlInfo?.attributes?.joinToString(" ") { "${it.first}:${it.second}" }?.lowercase().orEmpty()
                val htmlType = node.htmlInfo?.attributes
                    ?.firstOrNull { it.first.equals("type", ignoreCase = true) }
                    ?.second?.lowercase().orEmpty()
                val combinedHint = "$idEntry $hintText $contentDesc $htmlAttrs"

                val variation = node.inputType and InputType.TYPE_MASK_VARIATION
                val isEditableOrInput =
                    "edittext" in className ||
                        node.autofillType == View.AUTOFILL_TYPE_TEXT ||
                        node.inputType != InputType.TYPE_NULL ||
                        node.htmlInfo?.tag.equals("input", ignoreCase = true) ||
                        hints.isNotEmpty()

                if (isEditableOrInput) {
                    val rawAutofillText = node.autofillValue?.takeIf { it.isText }?.textValue?.toString().orEmpty()
                    val fallbackText = node.text?.toString().orEmpty()
                    val textVal = rawAutofillText.ifBlank { fallbackText }.trim()

                    val isPasswordByHint = hints.any {
                        it == View.AUTOFILL_HINT_PASSWORD || "password" in it || "newpassword" in it
                    } || htmlType == "password" || "password" in combinedHint || "passcode" in combinedHint

                    val isPasswordByInputType =
                        variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                            variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                            variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
                            variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD

                    val isUsernameByHint = hints.any {
                        it == View.AUTOFILL_HINT_USERNAME ||
                            it == View.AUTOFILL_HINT_EMAIL_ADDRESS ||
                            it == View.AUTOFILL_HINT_PHONE ||
                            "email" in it || "user" in it || "phone" in it
                    } || htmlType == "email" || htmlType == "tel" ||
                        listOf("email", "gmail", "user", "login", "phone", "mobile", "account", "contact", "identifier").any { it in combinedHint }

                    val isEmailByInputType =
                        variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
                            variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS ||
                            variation == InputType.TYPE_CLASS_PHONE

                    when {
                        isPasswordByHint || isPasswordByInputType -> {
                            if (out.passwordId == null || textVal.isNotBlank()) {
                                out.passwordId = autofillId
                                if (textVal.isNotBlank()) out.passwordValue = textVal
                            }
                        }
                        isUsernameByHint || isEmailByInputType -> {
                            if (out.usernameId == null || textVal.isNotBlank()) {
                                out.usernameId = autofillId
                                if (textVal.isNotBlank()) out.usernameValue = textVal
                            }
                        }
                    }
                }
            }
        }

        for (i in 0 until node.childCount) {
            traverse(node.getChildAt(i), out)
        }
    }
}